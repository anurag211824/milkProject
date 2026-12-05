import type {
  AttendanceDay, AttendanceQuery, AttendanceRecord, AttendanceStatus, AuthUser, BulkAttendanceInput, CreateAttendanceInput, FieldError,
  Pagination, Role, UpdateAttendanceInput,
} from "@milk/shared";
import { isPgError } from "../../db/pgErrors.js";
import { query, queryOne, type Queryable } from "../../db/query.js";
import { withTransaction } from "../../db/transaction.js";
import { ApiError } from "../../kernel/ApiError.js";
import { endOfMonth, todayInBusinessTz } from "../../kernel/dates.js";
import { formatDay } from "../../kernel/format.js";
import { buildPagination, pageOffset, SqlFilter } from "../../kernel/pagination.js";
import { hasPermission } from "../../kernel/permissions.js";
import { writeAudit, type AuditContext } from "../audit-logs/audit.repository.js";

const SELECT = `SELECT a.id, a.employee_id, e.name AS employee_name, e.role, a.attendance_date, a.status, a.note
  FROM employee_attendance a JOIN employees e ON e.id = a.employee_id`;

export async function list(q: AttendanceQuery): Promise<{ rows: AttendanceRecord[]; pagination: Pagination }> {
  const filter = new SqlFilter();
  if (q.employee_id) filter.add("a.employee_id = ?", q.employee_id);
  const day = q.attendance_date ?? q.date;
  if (day) filter.add("a.attendance_date = ?::date", day);
  if (q.month) {
    filter.add("a.attendance_date >= ?::date", `${q.month}-01`);
    filter.add("a.attendance_date <= ?::date", endOfMonth(`${q.month}-01`));
  }
  if (q.status) filter.add("a.status = ?", q.status);
  const where = filter.where();
  const count = await queryOne<{ total: number }>(`SELECT count(*)::int AS total FROM employee_attendance a ${where}`, filter.params);
  const limit = filter.param(q.limit);
  const offset = filter.param(pageOffset(q));
  const direction = q.order === "asc" ? "ASC" : "DESC";
  const rows = await query<AttendanceRecord>(`${SELECT} ${where} ORDER BY a.attendance_date ${direction}, e.name LIMIT ${limit} OFFSET ${offset}`, filter.params);
  return { rows, pagination: buildPagination(q, count?.total ?? 0) };
}

export async function get(id: number, db?: Queryable): Promise<AttendanceRecord> {
  const row = await queryOne<AttendanceRecord>(`${SELECT} WHERE a.id = $1`, [id], db);
  if (!row) throw ApiError.notFound("Attendance record not found");
  return row;
}

/** Everyone may read their own attendance list; others need attendance:read. */
export function assertCanRead(employeeId: number, viewer: AuthUser): void {
  if (employeeId !== viewer.id && !hasPermission(viewer, "attendance:read")) throw ApiError.forbidden();
}

type Check = { ok: true } | { ok: false; status: 409 | 422; error: FieldError };

/** The person must have worked here on that day, the day must not be in the future, and not be marked already. */
async function check(input: CreateAttendanceInput, db: Queryable): Promise<Check> {
  if (input.attendance_date > todayInBusinessTz()) return { ok: false, status: 422, error: { path: "attendance_date", message: "Attendance cannot be marked for a future day" } };
  const person = await queryOne<{ name: string; joining_date: string; leaving_date: string | null }>(
    "SELECT name, joining_date, leaving_date FROM employees WHERE id = $1",
    [input.employee_id],
    db,
  );
  if (!person) return { ok: false, status: 422, error: { path: "employee_id", message: "Choose an existing employee" } };
  if (input.attendance_date < person.joining_date || (person.leaving_date && input.attendance_date > person.leaving_date)) {
    return { ok: false, status: 422, error: { path: "employee_id", message: `${person.name} did not work here on ${formatDay(input.attendance_date)}` } };
  }
  const exists = await queryOne("SELECT id FROM employee_attendance WHERE employee_id = $1 AND attendance_date = $2", [input.employee_id, input.attendance_date], db);
  if (exists) return { ok: false, status: 409, error: { path: "employee_id", message: `${person.name} is already marked for ${formatDay(input.attendance_date)}` } };
  return { ok: true };
}

async function insert(input: CreateAttendanceInput, db: Queryable): Promise<number> {
  try {
    const row = await queryOne<{ id: number }>(
      "INSERT INTO employee_attendance (employee_id, attendance_date, status, note) VALUES ($1, $2, $3, $4) RETURNING id",
      [input.employee_id, input.attendance_date, input.status, input.note || null],
      db,
    );
    if (!row) throw new Error("Attendance insert returned no row");
    return row.id;
  } catch (error) {
    if (isPgError(error) && error.code === "23505") throw ApiError.conflict("This person was just marked by someone else");
    throw error;
  }
}

export async function create(input: CreateAttendanceInput): Promise<AttendanceRecord> {
  return withTransaction(async (client) => {
    const result = await check(input, client);
    if (!result.ok) throw new ApiError(result.status, result.error.message, [result.error]);
    return get(await insert(input, client), client);
  });
}

/** All or nothing: any bad row means nothing is saved, and every bad row is listed by index. */
export async function createBulk(input: BulkAttendanceInput): Promise<AttendanceRecord[]> {
  return withTransaction(async (client) => {
    const errors: FieldError[] = [];
    const seen = new Set<string>();
    for (const [index, record] of input.records.entries()) {
      const key = `${record.employee_id}|${record.attendance_date}`;
      if (seen.has(key)) {
        errors.push({ path: `records.${index}.employee_id`, message: "This person appears twice for the same day" });
        continue;
      }
      seen.add(key);
      const result = await check(record, client);
      if (!result.ok) errors.push({ path: `records.${index}.${result.error.path}`, message: result.error.message });
    }
    if (errors.length > 0) throw ApiError.unprocessable(`${errors.length} row(s) need attention. Nothing was saved.`, errors);
    const saved: AttendanceRecord[] = [];
    for (const record of input.records) saved.push(await get(await insert(record, client), client));
    return saved;
  });
}

export async function update(id: number, input: UpdateAttendanceInput, audit: AuditContext): Promise<AttendanceRecord> {
  return withTransaction(async (client) => {
    await client.query("SELECT id FROM employee_attendance WHERE id = $1 FOR UPDATE", [id]);
    const before = await get(id, client);
    await client.query("UPDATE employee_attendance SET status = $2, note = $3 WHERE id = $1", [
      id, input.status ?? before.status, input.note === undefined ? before.note : input.note,
    ]);
    const after = await get(id, client);
    await writeAudit(audit, { action: "attendance.update", entity: "employee_attendance", entityId: id, before, after }, client);
    return after;
  });
}

/** Staff expected on a day (active, joined, not left; the owner is not tracked) with their mark, if any. */
export async function day(date?: string): Promise<AttendanceDay> {
  const target = date ?? todayInBusinessTz();
  const people = await query<{ employee_id: number; employee_name: string; role: Role }>(
    `SELECT id AS employee_id, name AS employee_name, role FROM employees
     WHERE role <> 'owner' AND joining_date <= $1 AND (leaving_date IS NULL OR leaving_date >= $1)
       AND (is_active OR leaving_date IS NOT NULL)
     ORDER BY CASE role WHEN 'manager' THEN 0 WHEN 'supervisor' THEN 1 ELSE 2 END, name`,
    [target],
  );
  const records = await query<AttendanceRecord>(`${SELECT} WHERE a.attendance_date = $1`, [target]);
  const byEmployee = new Map(records.map((record) => [record.employee_id, record]));
  const counts = { present: 0, half_day: 0, leave: 0, absent: 0, not_marked: 0 };
  const rows = people.map((person) => {
    const record = byEmployee.get(person.employee_id) ?? null;
    if (record) counts[record.status] += 1;
    else counts.not_marked += 1;
    return { ...person, record };
  });
  return { date: target, counts, people: rows };
}

/** Who was absent (and who is still not marked) on a day. */
export async function absentees(date?: string): Promise<{ date: string; absent: AttendanceRecord[]; on_leave: AttendanceRecord[]; not_marked: { employee_id: number; employee_name: string; role: Role }[] }> {
  const sheet = await day(date);
  const pick = (status: AttendanceStatus) => sheet.people.flatMap((p) => (p.record?.status === status ? [p.record] : []));
  return {
    date: sheet.date,
    absent: pick("absent"),
    on_leave: pick("leave"),
    not_marked: sheet.people.filter((p) => !p.record).map(({ employee_id, employee_name, role }) => ({ employee_id, employee_name, role })),
  };
}
