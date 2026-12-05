import type { AuthUser, ChangePasswordInput, LoginInput, ResetPasswordInput } from "@milk/shared";
import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import type { Queryable } from "../../db/query.js";
import { withTransaction } from "../../db/transaction.js";
import { ApiError } from "../../kernel/ApiError.js";
import { permissionsOf } from "../../kernel/permissions.js";
import { writeAudit, type AuditContext } from "../audit-logs/audit.repository.js";
import * as repo from "./auth.repository.js";
import type { EmployeeAuthRow } from "./auth.repository.js";
import { hashPassword, verifyPassword } from "./passwords.js";
import { resetLinkDelivery } from "./resetDelivery.js";
import { accessTokenTtlSeconds, generateOpaqueToken, hashToken, signAccessToken } from "./tokens.js";

const RESET_TOKEN_MINUTES = 30;

export interface SessionMeta {
  userAgent: string | null;
}

export interface Session {
  accessToken: string;
  expiresInSeconds: number;
  user: AuthUser;
  refreshToken: string;
  refreshExpiresAt: Date;
}

/** Helpers never log in; inactive or password-less employees cannot log in. */
export function canLogin(row: EmployeeAuthRow): boolean {
  return row.is_active && row.role !== "helper" && row.password_hash !== null && row.email !== null;
}

export function toAuthUser(row: EmployeeAuthRow): AuthUser {
  return { id: row.id, name: row.name, email: row.email, phone: row.phone, role: row.role, permissions: permissionsOf(row.role) };
}

export async function findAuthUserById(id: number): Promise<AuthUser | undefined> {
  const row = await repo.findEmployeeById(id);
  return row && canLogin(row) ? toAuthUser(row) : undefined;
}

async function issueSession(row: EmployeeAuthRow, meta: SessionMeta, db?: Queryable): Promise<Session & { tokenId: number }> {
  const refreshToken = generateOpaqueToken();
  const refreshExpiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86_400_000);
  const tokenId = await repo.insertRefreshToken(
    { employeeId: row.id, tokenHash: hashToken(refreshToken), expiresAt: refreshExpiresAt, userAgent: meta.userAgent },
    db,
  );
  return {
    accessToken: signAccessToken(row.id, row.role),
    expiresInSeconds: accessTokenTtlSeconds(),
    user: toAuthUser(row),
    refreshToken,
    refreshExpiresAt,
    tokenId,
  };
}

export async function login(input: LoginInput, meta: SessionMeta): Promise<Session> {
  const row = await repo.findEmployeeByEmail(input.email);
  const passwordOk = await verifyPassword(row?.password_hash ?? null, input.password);
  if (!row || !passwordOk) throw ApiError.unauthorized("Email or password is incorrect");
  if (!canLogin(row)) throw ApiError.unauthorized("This account cannot sign in. Please contact the owner.");
  return issueSession(row, meta);
}

type RefreshOutcome = { kind: "ok"; session: Session } | { kind: "reused"; employeeId: number } | { kind: "invalid" };

/**
 * Rotates the refresh token. Reusing an already-rotated token revokes every session of
 * that employee (the token may have been stolen); the revocation is committed before failing.
 * Tokens revoked by logout or a password change are just rejected.
 */
export async function refreshSession(rawToken: string | undefined, meta: SessionMeta): Promise<Session> {
  if (!rawToken) throw ApiError.unauthorized();
  const outcome = await withTransaction<RefreshOutcome>(async (client) => {
    const token = await repo.findRefreshTokenForUpdate(hashToken(rawToken), client);
    if (!token) return { kind: "invalid" };
    if (token.revoked_at !== null) {
      if (token.replaced_by === null) return { kind: "invalid" };
      await repo.revokeAllRefreshTokens(token.employee_id, client);
      return { kind: "reused", employeeId: token.employee_id };
    }
    if (token.expires_at.getTime() <= Date.now()) return { kind: "invalid" };
    const employee = await repo.findEmployeeById(token.employee_id, client);
    if (!employee || !canLogin(employee)) {
      await repo.revokeRefreshToken(token.id, client);
      return { kind: "invalid" };
    }
    const session = await issueSession(employee, meta, client);
    await repo.markRefreshTokenRotated(token.id, session.tokenId, client);
    return { kind: "ok", session };
  });
  if (outcome.kind === "ok") return outcome.session;
  if (outcome.kind === "reused") {
    logger.warn({ employeeId: outcome.employeeId }, "Refresh token reuse detected; all sessions revoked");
    throw ApiError.unauthorized("For your safety you were signed out everywhere. Please sign in again.");
  }
  throw ApiError.unauthorized("Your session has ended. Please sign in again.");
}

export async function logout(rawToken: string | undefined): Promise<void> {
  if (!rawToken) return;
  const token = await repo.findRefreshTokenByHash(hashToken(rawToken));
  if (token) await repo.revokeRefreshToken(token.id);
}

/** Changes the password and signs out every other session (this one stays signed in). */
export async function changePassword(
  user: AuthUser,
  input: ChangePasswordInput,
  currentRefreshToken: string | undefined,
  audit: AuditContext,
): Promise<void> {
  const row = await repo.findEmployeeById(user.id);
  if (!row || !(await verifyPassword(row.password_hash, input.currentPassword))) {
    throw ApiError.unprocessable("Current password is incorrect", [
      { path: "currentPassword", message: "Current password is incorrect" },
    ]);
  }
  const newHash = await hashPassword(input.newPassword);
  await withTransaction(async (client) => {
    await repo.updatePasswordHash(user.id, newHash, client);
    const current = currentRefreshToken ? await repo.findRefreshTokenByHash(hashToken(currentRefreshToken), client) : undefined;
    const keepId = current && current.employee_id === user.id ? current.id : undefined;
    await repo.revokeAllRefreshTokens(user.id, client, keepId);
    await writeAudit(audit, { action: "auth.password.change", entity: "employees", entityId: user.id }, client);
  });
}

/** Always succeeds from the caller's view, so it never reveals which emails exist. */
export async function forgotPassword(email: string): Promise<void> {
  const row = await repo.findEmployeeByEmail(email);
  if (!row || !canLogin(row) || row.email === null) return;
  await repo.expireOpenResetTokens(row.id);
  const token = generateOpaqueToken();
  const expiresAt = new Date(Date.now() + RESET_TOKEN_MINUTES * 60_000);
  await repo.insertPasswordResetToken(row.id, hashToken(token), expiresAt);
  const link = `${env.APP_BASE_URL.replace(/\/$/, "")}/reset-password?token=${encodeURIComponent(token)}`;
  resetLinkDelivery.send({ employeeId: row.id, email: row.email, link });
}

/** Single-use, 30-minute reset token. Signs out every session after the change. */
export async function resetPassword(input: ResetPasswordInput, requestId: string): Promise<void> {
  const newHash = await hashPassword(input.newPassword);
  const done = await withTransaction(async (client) => {
    const token = await repo.findResetTokenForUpdate(hashToken(input.token), client);
    if (!token || token.used_at !== null || token.expires_at.getTime() <= Date.now()) return false;
    const employee = await repo.findEmployeeById(token.employee_id, client);
    if (!employee || !canLogin(employee)) return false;
    await repo.updatePasswordHash(employee.id, newHash, client);
    await repo.markResetTokenUsed(token.id, client);
    await repo.revokeAllRefreshTokens(employee.id, client);
    await writeAudit(
      { actorId: employee.id, requestId },
      { action: "auth.password.reset", entity: "employees", entityId: employee.id },
      client,
    );
    return true;
  });
  if (!done) throw ApiError.unprocessable("This reset link is invalid or has expired. Please request a new one.");
}
