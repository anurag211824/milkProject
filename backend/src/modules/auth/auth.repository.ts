import type { Role } from "@milk/shared";
import { query, queryOne, type Queryable } from "../../db/query.js";

export interface EmployeeAuthRow {
  id: number;
  name: string;
  email: string | null;
  phone: string;
  role: Role;
  is_active: boolean;
  password_hash: string | null;
}

const AUTH_COLUMNS = "id, name, email, phone, role, is_active, password_hash";

export function findEmployeeByEmail(email: string, db?: Queryable): Promise<EmployeeAuthRow | undefined> {
  return queryOne<EmployeeAuthRow>(`SELECT ${AUTH_COLUMNS} FROM employees WHERE lower(email) = lower($1)`, [email], db);
}

export function findEmployeeById(id: number, db?: Queryable): Promise<EmployeeAuthRow | undefined> {
  return queryOne<EmployeeAuthRow>(`SELECT ${AUTH_COLUMNS} FROM employees WHERE id = $1`, [id], db);
}

export async function updatePasswordHash(id: number, passwordHash: string, db?: Queryable): Promise<void> {
  await query("UPDATE employees SET password_hash = $1 WHERE id = $2", [passwordHash, id], db);
}

export interface RefreshTokenRow {
  id: number;
  employee_id: number;
  expires_at: Date;
  revoked_at: Date | null;
  replaced_by: number | null;
}

const TOKEN_COLUMNS = "id, employee_id, expires_at, revoked_at, replaced_by";

export async function insertRefreshToken(
  row: { employeeId: number; tokenHash: string; expiresAt: Date; userAgent: string | null },
  db?: Queryable,
): Promise<number> {
  const inserted = await queryOne<{ id: number }>(
    "INSERT INTO refresh_tokens (employee_id, token_hash, expires_at, user_agent) VALUES ($1, $2, $3, $4) RETURNING id",
    [row.employeeId, row.tokenHash, row.expiresAt, row.userAgent],
    db,
  );
  if (!inserted) throw new Error("Refresh token insert returned no row");
  return inserted.id;
}

export function findRefreshTokenForUpdate(tokenHash: string, db: Queryable): Promise<RefreshTokenRow | undefined> {
  return queryOne<RefreshTokenRow>(`SELECT ${TOKEN_COLUMNS} FROM refresh_tokens WHERE token_hash = $1 FOR UPDATE`, [tokenHash], db);
}

export function findRefreshTokenByHash(tokenHash: string, db?: Queryable): Promise<RefreshTokenRow | undefined> {
  return queryOne<RefreshTokenRow>(`SELECT ${TOKEN_COLUMNS} FROM refresh_tokens WHERE token_hash = $1`, [tokenHash], db);
}

export async function revokeRefreshToken(id: number, db?: Queryable): Promise<void> {
  await query("UPDATE refresh_tokens SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL", [id], db);
}

/** Marks a token as rotated: revoked and replaced by a newer one. */
export async function markRefreshTokenRotated(id: number, replacedBy: number, db: Queryable): Promise<void> {
  await query("UPDATE refresh_tokens SET revoked_at = now(), replaced_by = $2 WHERE id = $1", [id, replacedBy], db);
}

/** Revokes every active refresh token of an employee, optionally keeping one (the current session). */
export async function revokeAllRefreshTokens(employeeId: number, db?: Queryable, exceptId?: number): Promise<void> {
  await query(
    "UPDATE refresh_tokens SET revoked_at = now() WHERE employee_id = $1 AND revoked_at IS NULL AND id IS DISTINCT FROM $2",
    [employeeId, exceptId ?? null],
    db,
  );
}

export interface ResetTokenRow {
  id: number;
  employee_id: number;
  expires_at: Date;
  used_at: Date | null;
}

export async function insertPasswordResetToken(employeeId: number, tokenHash: string, expiresAt: Date): Promise<void> {
  await query(
    "INSERT INTO password_reset_tokens (employee_id, token_hash, expires_at) VALUES ($1, $2, $3)",
    [employeeId, tokenHash, expiresAt],
  );
}

export function findResetTokenForUpdate(tokenHash: string, db: Queryable): Promise<ResetTokenRow | undefined> {
  return queryOne<ResetTokenRow>(
    "SELECT id, employee_id, expires_at, used_at FROM password_reset_tokens WHERE token_hash = $1 FOR UPDATE",
    [tokenHash],
    db,
  );
}

export async function markResetTokenUsed(id: number, db: Queryable): Promise<void> {
  await query("UPDATE password_reset_tokens SET used_at = now() WHERE id = $1", [id], db);
}

/** Older unused reset links stop working once a new one is requested. */
export async function expireOpenResetTokens(employeeId: number): Promise<void> {
  await query(
    "UPDATE password_reset_tokens SET used_at = now() WHERE employee_id = $1 AND used_at IS NULL",
    [employeeId],
  );
}
