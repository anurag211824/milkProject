import type {
  AuthUser, CreateEmployeeInput, EmployeeListItem, EmployeeProfile, EmployeeStatusInput, EmployeesQuery, Pagination, Role,
  UpdateEmployeeInput,
} from "@milk/shared";
import { isPgError } from "../../db/pgErrors.js";
import { query, queryOne, type Queryable } from "../../db/query.js";
import { withTransaction } from "../../db/transaction.js";
import { ApiError } from "../../kernel/ApiError.js";
import { startOfMonth, todayInBusinessTz } from "../../kernel/dates.js";
import { money } from "../../kernel/money.js";
import { buildPagination, orderBy, pageOffset, SqlFilter } from "../../kernel/pagination.js";
import { hasPermission } from "../../kernel/permissions.js";
import { likePattern } from "../../kernel/sql.js";
import { writeAudit, type AuditContext } from "../audit-logs/audit.repository.js";
import { revokeAllRefreshTokens } from "../auth/auth.repository.js";
import { profile } from "./employees.service.js";

interface ListRow {
  id: number;
  name: string;
  phone: string;
  email: string | null;
  role: Role;
  joining_date: string;
  leaving_date: string | null;
  monthly_salary: string;
  is_active: boolean;
  has_login: boolean;
  worked: string | null;
  marked: number;
}

const SORT = { name: "e.name", role: "e.role", joining_date: "e.joining_date" } as const;

/** Staff list with this month's attendance rate. Supervisors (read-basic) get name, phone and role only. */
export async function list(q: EmployeesQuery, viewer: AuthUser): Promise<{ rows: EmployeeListItem[]; pagination: Pagination }> {
  const filter = new SqlFilter();
  if (q.role) filter.add("e.role = ?", q.role);
  if (q.is_active !== undefined) filter.add("e.is_active = ?", q.is_active);
  if (q.search) filter.add("(e.name ILIKE ? OR e.phone ILIKE ? OR e.email ILIKE ?)", likePattern(q.search));
  if (q.joiningDate) filter.add("e.joining_date >= ?::date", q.joiningDate);
  const where = filter.where();
  const count = await queryOne<{ total: number }>(`SELECT count(*)::int AS total FROM employees e ${where}`, filter.params);
  const monthStart = filter.param(startOfMonth(todayInBusinessTz()));
  const limit = filter.param(q.limit);
  const offset = filter.param(pageOffset(q));
  const rows = await query<ListRow>(
    `SELECT e.id, e.name, e.phone, e.email, e.role, e.joining_date, e.leaving_date, e.monthly_salary, e.is_active,
       (e.password_hash IS NOT NULL AND e.email IS NOT NULL) AS has_login,
       sum(CASE a.status WHEN 'present' THEN 1 WHEN 'leave' THEN 1 WHEN 'half_day' THEN 0.5 ELSE 0 END) AS worked,
       count(a.id)::int AS marked
     FROM employees e LEFT JOIN employee_attendance a ON a.employee_id = e.id AND a.attendance_date >= ${monthStart}::date
     ${where} GROUP BY e.id ${orderBy(SORT, q.sortBy, q.order, "e.id")} LIMIT ${limit} OFFSET ${offset}`,
    filter.params,
  );
  const full = hasPermission(viewer, "employees:read");
  return {
    rows: rows.map((row) => {
      const rate = row.marked === 0 ? null : Math.round((Number(row.worked ?? 0) / row.marked) * 1000) / 10;
      const basic = { id: row.id, name: row.name, phone: row.phone, role: row.role, is_active: row.is_active, attendance_rate_month: rate };
      if (!full) return basic;
      return {
        ...basic, email: row.email, joining_date: row.joining_date, leaving_date: row.leaving_date,
        monthly_salary: money(row.monthly_salary), has_login: row.has_login,
      };
    }),
    pagination: buildPagination(q, count?.total ?? 0),
  };
}

const SENIOR: readonly Role[] = ["owner", "manager"];

/** Only the owner may create, edit or appoint owners and managers. */
function checkRoleChange(viewer: AuthUser, currentRole: Role | null, nextRole: Role): void {
  if (viewer.role === "owner") return;
  if (SENIOR.includes(nextRole) || (currentRole !== null && SENIOR.includes(currentRole))) {
    throw ApiError.forbidden("Only the owner can add or change owners and managers");
  }
}

async function ensureUnique(phone: string | undefined, email: string | null | undefined, exceptId: number | null, db: Queryable): Promise<void> {
  if (phone) {
    const taken = await queryOne<{ name: string }>("SELECT name FROM employees WHERE phone = $1 AND id IS DISTINCT FROM $2", [phone, exceptId], db);
    if (taken) throw new ApiError(409, `This phone number already belongs to ${taken.name}`, [{ path: "phone", message: `Used by ${taken.name}` }]);
  }
  if (email) {
    const taken = await queryOne<{ name: string }>("SELECT name FROM employees WHERE lower(email) = lower($1) AND id IS DISTINCT FROM $2", [email, exceptId], db);
    if (taken) throw new ApiError(409, `This email already belongs to ${taken.name}`, [{ path: "email", message: `Used by ${taken.name}` }]);
  }
}

function duplicate(error: unknown): never {
  if (isPgError(error) && error.code === "23505") throw ApiError.conflict("Another employee already has this phone number or email");
  throw error;
}

export async function create(input: CreateEmployeeInput, viewer: AuthUser, audit: AuditContext): Promise<EmployeeProfile> {
  checkRoleChange(viewer, null, input.role);
  return withTransaction(async (client) => {
    await ensureUnique(input.phone, input.email, null, client);
    const row = await queryOne<{ id: number }>(
      `INSERT INTO employees (name, phone, email, role, joining_date, monthly_salary) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [input.name, input.phone, input.email ?? null, input.role, input.joining_date, input.monthly_salary.toFixed(2)],
      client,
    ).catch(duplicate);
    if (!row) throw new Error("Employee insert returned no row");
    await writeAudit(audit, { action: "employees.create", entity: "employees", entityId: row.id, after: input }, client);
    return profileIn(row.id, viewer, client);
  });
}

async function profileIn(id: number, viewer: AuthUser, db: Queryable): Promise<EmployeeProfile> {
  const row = await queryOne<{ id: number }>("SELECT id FROM employees WHERE id = $1", [id], db);
  if (!row) throw ApiError.notFound("Employee not found");
  return profile(id, viewer, db);
}

export async function update(id: number, input: UpdateEmployeeInput, viewer: AuthUser, audit: AuditContext): Promise<EmployeeProfile> {
  return withTransaction(async (client) => {
    const before = await queryOne<{ role: Role; joining_date: string; leaving_date: string | null }>(
      "SELECT role, joining_date, leaving_date FROM employees WHERE id = $1 FOR UPDATE",
      [id],
      client,
    );
    if (!before) throw ApiError.notFound("Employee not found");
    checkRoleChange(viewer, before.role, input.role ?? before.role);
    if (id === viewer.id && input.role && input.role !== before.role) throw ApiError.conflict("You cannot change your own role");
    await ensureUnique(input.phone, input.email, id, client);
    const joining = input.joining_date ?? before.joining_date;
    if (before.leaving_date && before.leaving_date < joining) {
      throw ApiError.unprocessable("The joining date must be before the leaving date", [{ path: "joining_date", message: "Pick an earlier date" }]);
    }
    await client.query(
      `UPDATE employees SET name = COALESCE($2, name), phone = COALESCE($3, phone),
         email = CASE WHEN $4::boolean THEN $5 ELSE email END, role = COALESCE($6, role),
         joining_date = $7, monthly_salary = COALESCE($8, monthly_salary) WHERE id = $1`,
      [id, input.name ?? null, input.phone ?? null, input.email !== undefined, input.email ?? null, input.role ?? null, joining,
        input.monthly_salary === undefined ? null : input.monthly_salary.toFixed(2)],
    ).catch(duplicate);
    // A helper can never sign in, so changing someone to helper removes any login.
    if (input.role === "helper") {
      await client.query("UPDATE employees SET password_hash = NULL WHERE id = $1", [id]);
      await revokeAllRefreshTokens(id, client);
    }
    await writeAudit(audit, { action: "employees.update", entity: "employees", entityId: id, before, after: input }, client);
    return profileIn(id, viewer, client);
  });
}

/** Leaving keeps every record; the person is signed out everywhere. Rejoining clears the leaving date. */
export async function setStatus(id: number, input: EmployeeStatusInput, viewer: AuthUser, audit: AuditContext): Promise<EmployeeProfile> {
  return withTransaction(async (client) => {
    const target = await queryOne<{ role: Role; is_active: boolean; joining_date: string }>(
      "SELECT role, is_active, joining_date FROM employees WHERE id = $1 FOR UPDATE",
      [id],
      client,
    );
    if (!target) throw ApiError.notFound("Employee not found");
    checkRoleChange(viewer, target.role, target.role);
    if (!input.is_active) {
      if (id === viewer.id) throw ApiError.conflict("You cannot mark yourself as left");
      if (target.role === "owner") {
        const owners = await queryOne<{ count: number }>("SELECT count(*)::int AS count FROM employees WHERE role = 'owner' AND is_active", [], client);
        if ((owners?.count ?? 0) <= 1) throw ApiError.conflict("The business needs at least one active owner");
      }
      const leaving = input.leaving_date ?? todayInBusinessTz();
      if (leaving < target.joining_date) {
        throw ApiError.unprocessable("The leaving date is before the joining date", [{ path: "leaving_date", message: "Pick a later date" }]);
      }
      await client.query("UPDATE employees SET is_active = false, leaving_date = $2 WHERE id = $1", [id, leaving]);
      await revokeAllRefreshTokens(id, client);
    } else {
      await client.query("UPDATE employees SET is_active = true, leaving_date = NULL WHERE id = $1", [id]);
    }
    await writeAudit(audit, { action: input.is_active ? "employees.rejoin" : "employees.leave", entity: "employees", entityId: id, before: { is_active: target.is_active }, after: input }, client);
    return profileIn(id, viewer, client);
  });
}
