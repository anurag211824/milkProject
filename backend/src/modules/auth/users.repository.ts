import type { Role, UsersQuery } from "@milk/shared";
import { query, queryOne, type Queryable } from "../../db/query.js";
import { orderBy, pageOffset, SqlFilter } from "../../kernel/pagination.js";
import { likePattern } from "../../kernel/sql.js";

export interface UserRow {
  id: number;
  name: string;
  phone: string;
  email: string | null;
  role: Role;
  is_active: boolean;
  has_login: boolean;
  can_have_login: boolean;
  joining_date: string;
}

export interface UserAccessRow {
  id: number;
  email: string | null;
  role: Role;
  is_active: boolean;
  password_hash: string | null;
}

const USER_COLUMNS = `e.id, e.name, e.phone, e.email, e.role, e.is_active,
  (e.password_hash IS NOT NULL AND e.email IS NOT NULL) AS has_login,
  (e.role <> 'helper') AS can_have_login, e.joining_date`;

const SORT_COLUMNS = { name: "e.name", role: "e.role", created_at: "e.created_at" } as const;

export async function listUsers(q: UsersQuery): Promise<{ rows: UserRow[]; total: number }> {
  const filter = new SqlFilter();
  if (q.search) filter.add("(e.name ILIKE ? OR e.email ILIKE ? OR e.phone ILIKE ?)", likePattern(q.search));
  if (q.role) filter.add("e.role = ?", q.role);
  if (q.is_active !== undefined) filter.add("e.is_active = ?", q.is_active);
  if (q.access === "enabled") filter.raw("e.password_hash IS NOT NULL AND e.email IS NOT NULL");
  if (q.access === "disabled") filter.raw("(e.password_hash IS NULL OR e.email IS NULL)");
  const where = filter.where();
  const count = await queryOne<{ total: number }>(`SELECT count(*)::int AS total FROM employees e ${where}`, filter.params);
  const limit = filter.param(q.limit);
  const offset = filter.param(pageOffset(q));
  const rows = await query<UserRow>(
    `SELECT ${USER_COLUMNS} FROM employees e ${where} ${orderBy(SORT_COLUMNS, q.sortBy, q.order, "e.id")} LIMIT ${limit} OFFSET ${offset}`,
    filter.params,
  );
  return { rows, total: count?.total ?? 0 };
}

export function findUserById(id: number, db?: Queryable): Promise<UserRow | undefined> {
  return queryOne<UserRow>(`SELECT ${USER_COLUMNS} FROM employees e WHERE e.id = $1`, [id], db);
}

export function lockUserForAccess(id: number, db: Queryable): Promise<UserAccessRow | undefined> {
  return queryOne<UserAccessRow>(
    "SELECT id, email, role, is_active, password_hash FROM employees WHERE id = $1 FOR UPDATE",
    [id],
    db,
  );
}

export async function isEmailTakenByOther(email: string, id: number, db: Queryable): Promise<boolean> {
  const row = await queryOne<{ id: number }>(
    "SELECT id FROM employees WHERE lower(email) = lower($1) AND id <> $2",
    [email, id],
    db,
  );
  return row !== undefined;
}

export async function setLoginAccess(
  id: number,
  values: { email: string | null; passwordHash: string | null },
  db: Queryable,
): Promise<void> {
  await query("UPDATE employees SET email = $2, password_hash = $3 WHERE id = $1", [id, values.email, values.passwordHash], db);
}
