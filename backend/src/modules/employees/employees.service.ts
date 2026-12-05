import type { AttendanceHistory, AttendanceStatus, AuthUser, EmployeeProfile, Role } from "@milk/shared";
import { query, queryOne, type Queryable } from "../../db/query.js";
import { ApiError } from "../../kernel/ApiError.js";
import { addDays, daysInclusive, todayInBusinessTz } from "../../kernel/dates.js";
import { money } from "../../kernel/money.js";
import { hasAnyPermission, hasPermission } from "../../kernel/permissions.js";

interface EmployeeRow {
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
}

const COLUMNS = `id, name, phone, email, role, joining_date, leaving_date, monthly_salary, is_active,
  (password_hash IS NOT NULL AND email IS NOT NULL) AS has_login`;

function basic(row: EmployeeRow): EmployeeProfile {
  return { id: row.id, name: row.name, phone: row.phone, role: row.role, is_active: row.is_active };
}

function full(row: EmployeeRow): EmployeeProfile {
  return {
    ...basic(row),
    email: row.email,
    joining_date: row.joining_date,
    leaving_date: row.leaving_date,
    monthly_salary: money(row.monthly_salary),
    has_login: row.has_login,
  };
}

/** Everyone may see their own profile; employees:read sees all fields; employees:read-basic sees name, phone, role. */
export async function profile(id: number, viewer: AuthUser, db?: Queryable): Promise<EmployeeProfile> {
  const own = id === viewer.id;
  if (!own && !hasAnyPermission(viewer, ["employees:read", "employees:read-basic"])) throw ApiError.forbidden();
  const row = await queryOne<EmployeeRow>(`SELECT ${COLUMNS} FROM employees WHERE id = $1`, [id], db);
  if (!row) throw ApiError.notFound("Employee not found");
  return own || hasPermission(viewer, "employees:read") ? full(row) : basic(row);
}

/** Active employees with one role (basic fields), for pickers such as "who delivered". */
export async function byRole(role: Role): Promise<EmployeeProfile[]> {
  const rows = await query<EmployeeRow>(`SELECT ${COLUMNS} FROM employees WHERE role = $1 AND is_active ORDER BY name`, [role]);
  return rows.map(basic);
}

const MAX_DAYS = 731;

/** Day-by-day attendance (default: the last 12 months) with totals and a month-by-month breakdown. */
export async function attendance(id: number, viewer: AuthUser, startDate?: string, endDate?: string): Promise<AttendanceHistory> {
  if (id !== viewer.id && !hasPermission(viewer, "attendance:read")) throw ApiError.forbidden();
  const exists = await queryOne<{ id: number }>("SELECT id FROM employees WHERE id = $1", [id]);
  if (!exists) throw ApiError.notFound("Employee not found");
  const end = endDate ?? todayInBusinessTz();
  const start = startDate ?? addDays(end, -364);
  if (start > end || daysInclusive(start, end) > MAX_DAYS) {
    throw ApiError.unprocessable("Choose a range of up to two years", [{ path: "startDate", message: "Choose a range of up to two years" }]);
  }
  const days = await query<{ date: string; status: AttendanceStatus; note: string | null }>(
    `SELECT attendance_date AS date, status, note FROM employee_attendance
     WHERE employee_id = $1 AND attendance_date BETWEEN $2 AND $3 ORDER BY attendance_date`,
    [id, start, end],
  );
  const empty = () => ({ present: 0, half_day: 0, leave: 0, absent: 0 });
  const totals = empty();
  const months = new Map<string, ReturnType<typeof empty>>();
  for (const day of days) {
    totals[day.status] += 1;
    const month = day.date.slice(0, 7);
    const bucket = months.get(month) ?? empty();
    bucket[day.status] += 1;
    months.set(month, bucket);
  }
  const marked = days.length;
  // Present counts 1, half day 0.5, paid leave 1, absent 0 (the payroll proration rule).
  const worked = totals.present + totals.half_day * 0.5 + totals.leave;
  return {
    employee_id: id,
    start_date: start,
    end_date: end,
    days,
    totals: { ...totals, marked_days: marked, attendance_rate: marked === 0 ? 0 : Math.round((worked / marked) * 1000) / 10 },
    months: [...months.entries()].map(([month, counts]) => ({ month, ...counts })),
  };
}
