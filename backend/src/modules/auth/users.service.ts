import type { AuthUser, Pagination, UserAccessInput, UsersQuery } from "@milk/shared";
import { withTransaction } from "../../db/transaction.js";
import { ApiError } from "../../kernel/ApiError.js";
import { buildPagination } from "../../kernel/pagination.js";
import { writeAudit, type AuditContext } from "../audit-logs/audit.repository.js";
import * as repo from "./auth.repository.js";
import { hashPassword } from "./passwords.js";
import { findUserById, isEmailTakenByOther, listUsers, lockUserForAccess, setLoginAccess, type UserRow } from "./users.repository.js";

export async function list(q: UsersQuery): Promise<{ rows: UserRow[]; pagination: Pagination }> {
  const { rows, total } = await listUsers(q);
  return { rows, pagination: buildPagination(q, total) };
}

/**
 * Gives or removes login access. Removing access clears the password and signs the
 * employee out everywhere; giving access needs an email and (if none exists) a password.
 */
export async function updateAccess(actor: AuthUser, id: number, input: UserAccessInput, audit: AuditContext): Promise<UserRow> {
  const passwordHash = input.password ? await hashPassword(input.password) : null;
  await withTransaction(async (client) => {
    const target = await lockUserForAccess(id, client);
    if (!target) throw ApiError.notFound("Employee not found");
    const before = { email: target.email, has_login: target.password_hash !== null && target.email !== null };

    if (!input.enabled) {
      if (target.id === actor.id) throw ApiError.conflict("You cannot remove your own login access");
      await setLoginAccess(id, { email: input.email ?? target.email, passwordHash: null }, client);
      await repo.revokeAllRefreshTokens(id, client);
    } else {
      if (target.role === "helper") {
        throw ApiError.unprocessable("Helpers cannot have a login. Their attendance is entered by a supervisor.");
      }
      if (!target.is_active) throw ApiError.unprocessable("Activate this employee before giving login access");
      const email = input.email ?? target.email;
      if (!email) {
        throw ApiError.unprocessable("An email is needed to give login access", [{ path: "email", message: "Enter an email address" }]);
      }
      const hash = passwordHash ?? target.password_hash;
      if (!hash) {
        throw ApiError.unprocessable("Set a password to give login access", [{ path: "password", message: "Enter a password" }]);
      }
      if (await isEmailTakenByOther(email, id, client)) {
        throw ApiError.conflict("This email is already used by another employee");
      }
      await setLoginAccess(id, { email, passwordHash: hash }, client);
      if (passwordHash) await repo.revokeAllRefreshTokens(id, client);
    }

    await writeAudit(
      audit,
      {
        action: input.enabled ? "users.access.enable" : "users.access.disable",
        entity: "employees",
        entityId: id,
        before,
        after: { email: input.email ?? target.email, has_login: input.enabled, password_changed: passwordHash !== null },
      },
      client,
    );
  });
  const updated = await findUserById(id);
  if (!updated) throw ApiError.notFound("Employee not found");
  return updated;
}
