import type {
  AuthUser, CreateEmployeePaymentInput, EmployeePayment, EmployeePaymentType, EmployeePaymentsQuery, Pagination, PaymentMode,
  UpdateEmployeePaymentInput,
} from "@milk/shared";
import { query, queryOne, type Queryable } from "../../db/query.js";
import { withTransaction } from "../../db/transaction.js";
import { ApiError } from "../../kernel/ApiError.js";
import { startOfMonth, todayInBusinessTz } from "../../kernel/dates.js";
import { money } from "../../kernel/money.js";
import { buildPagination, pageOffset, SqlFilter } from "../../kernel/pagination.js";
import { hasPermission } from "../../kernel/permissions.js";
import { writeAudit, type AuditContext } from "../audit-logs/audit.repository.js";

interface Row {
  id: number;
  employee_id: number;
  employee_name: string;
  amount: string;
  type: EmployeePaymentType;
  for_month: string;
  paid_on: string;
  mode: PaymentMode;
  note: string | null;
}

const SELECT = `SELECT p.id, p.employee_id, e.name AS employee_name, p.amount, p.type, to_char(p.for_month, 'YYYY-MM') AS for_month,
    p.paid_on, p.mode, p.note
  FROM employee_payments p JOIN employees e ON e.id = p.employee_id`;

const toPayment = (row: Row): EmployeePayment => ({ ...row, amount: money(row.amount) });

export async function list(q: EmployeePaymentsQuery): Promise<{ rows: EmployeePayment[]; pagination: Pagination }> {
  const filter = new SqlFilter();
  if (q.employee_id) filter.add("p.employee_id = ?", q.employee_id);
  if (q.type) filter.add("p.type = ?", q.type);
  if (q.for_month) filter.add("p.for_month = ?::date", `${q.for_month}-01`);
  if (q.paid_on) filter.add("p.paid_on = ?::date", q.paid_on);
  if (q.mode) filter.add("p.mode = ?", q.mode);
  const where = filter.where();
  const count = await queryOne<{ total: number }>(`SELECT count(*)::int AS total FROM employee_payments p ${where}`, filter.params);
  const limit = filter.param(q.limit);
  const offset = filter.param(pageOffset(q));
  const direction = q.order === "asc" ? "ASC" : "DESC";
  const rows = await query<Row>(`${SELECT} ${where} ORDER BY p.paid_on ${direction}, p.id ${direction} LIMIT ${limit} OFFSET ${offset}`, filter.params);
  return { rows: rows.map(toPayment), pagination: buildPagination(q, count?.total ?? 0) };
}

export async function get(id: number, db?: Queryable): Promise<EmployeePayment> {
  const row = await queryOne<Row>(`${SELECT} WHERE p.id = $1`, [id], db);
  if (!row) throw ApiError.notFound("Payment not found");
  return toPayment(row);
}

/** Anyone may see their own pay; others need employee-payments:read. */
export function assertCanRead(employeeId: number, viewer: AuthUser): void {
  if (employeeId !== viewer.id && !hasPermission(viewer, "employee-payments:read")) throw ApiError.forbidden();
}

/** Pay can be for the current month or earlier (not before joining); the payment date cannot be in the future. */
async function checkMonth(employeeId: number, forMonth: string, paidOn: string, db: Queryable): Promise<void> {
  const today = todayInBusinessTz();
  if (paidOn > today) throw ApiError.unprocessable("The payment date cannot be in the future", [{ path: "paid_on", message: "Pick today or earlier" }]);
  if (`${forMonth}-01` > startOfMonth(today)) throw ApiError.unprocessable("Pay can be for this month or earlier", [{ path: "for_month", message: "Pick this month or earlier" }]);
  const person = await queryOne<{ joining_date: string }>("SELECT joining_date FROM employees WHERE id = $1", [employeeId], db);
  if (!person) throw ApiError.unprocessable("Employee not found", [{ path: "employee_id", message: "Choose an existing employee" }]);
  if (`${forMonth}-01` < startOfMonth(person.joining_date)) {
    throw ApiError.unprocessable("This month is before the person joined", [{ path: "for_month", message: "Pick a month after joining" }]);
  }
}

export async function create(input: CreateEmployeePaymentInput, audit: AuditContext): Promise<EmployeePayment> {
  return withTransaction(async (client) => {
    const paidOn = input.paid_on ?? todayInBusinessTz();
    await checkMonth(input.employee_id, input.for_month, paidOn, client);
    const row = await queryOne<{ id: number }>(
      `INSERT INTO employee_payments (employee_id, amount, type, for_month, paid_on, mode, note) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [input.employee_id, input.amount.toFixed(2), input.type, `${input.for_month}-01`, paidOn, input.mode, input.note || null],
      client,
    );
    if (!row) throw new Error("Employee payment insert returned no row");
    const payment = await get(row.id, client);
    await writeAudit(audit, { action: "payroll.create", entity: "employee_payments", entityId: row.id, after: payment }, client);
    return payment;
  });
}

export async function update(id: number, input: UpdateEmployeePaymentInput, audit: AuditContext): Promise<EmployeePayment> {
  return withTransaction(async (client) => {
    await client.query("SELECT id FROM employee_payments WHERE id = $1 FOR UPDATE", [id]);
    const before = await get(id, client);
    const next = {
      amount: input.amount ?? before.amount,
      type: input.type ?? before.type,
      for_month: input.for_month ?? before.for_month,
      paid_on: input.paid_on ?? before.paid_on,
      mode: input.mode ?? before.mode,
      note: input.note === undefined ? before.note : input.note,
    };
    await checkMonth(before.employee_id, next.for_month, next.paid_on, client);
    await client.query(
      "UPDATE employee_payments SET amount = $2, type = $3, for_month = $4, paid_on = $5, mode = $6, note = $7 WHERE id = $1",
      [id, next.amount.toFixed(2), next.type, `${next.for_month}-01`, next.paid_on, next.mode, next.note],
    );
    const after = await get(id, client);
    await writeAudit(audit, { action: "payroll.update", entity: "employee_payments", entityId: id, before, after }, client);
    return after;
  });
}
