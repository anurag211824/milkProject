import type { AuthUser, CreateExpenseInput, Expense, ExpenseCategory, ExpensesQuery, Pagination, PaymentMode, UpdateExpenseInput } from "@milk/shared";
import { query, queryOne, type Queryable } from "../../db/query.js";
import { withTransaction } from "../../db/transaction.js";
import { ApiError } from "../../kernel/ApiError.js";
import { todayInBusinessTz } from "../../kernel/dates.js";
import { money } from "../../kernel/money.js";
import { buildPagination, pageOffset, SqlFilter } from "../../kernel/pagination.js";
import { writeAudit, type AuditContext } from "../audit-logs/audit.repository.js";

interface Row {
  id: number;
  expense_date: string;
  category: ExpenseCategory;
  amount: string;
  cow_id: number | null;
  cow_name: string | null;
  mode: PaymentMode;
  note: string | null;
  recorded_by: number | null;
  recorded_by_name: string | null;
}

const SELECT = `SELECT x.id, x.expense_date, x.category, x.amount, x.cow_id, c.name AS cow_name, x.mode, x.note, x.recorded_by,
    e.name AS recorded_by_name
  FROM expenses x LEFT JOIN cows c ON c.id = x.cow_id LEFT JOIN employees e ON e.id = x.recorded_by`;

const toExpense = (row: Row): Expense => ({ ...row, amount: money(row.amount) });

/** Staff pay is kept in Payroll so it is never counted twice. */
const PAYROLL_WORDS = /\b(salary|salaries|wage|wages|payroll)\b/i;

export async function list(q: ExpensesQuery): Promise<{ rows: Expense[]; pagination: Pagination }> {
  const filter = new SqlFilter();
  if (q.category) filter.add("x.category = ?", q.category);
  if (q.expense_date) filter.add("x.expense_date = ?::date", q.expense_date);
  if (q.startDate) filter.add("x.expense_date >= ?::date", q.startDate);
  if (q.endDate) filter.add("x.expense_date <= ?::date", q.endDate);
  if (q.cow_id) filter.add("x.cow_id = ?", q.cow_id);
  if (q.mode) filter.add("x.mode = ?", q.mode);
  if (q.recorded_by) filter.add("x.recorded_by = ?", q.recorded_by);
  const where = filter.where();
  const count = await queryOne<{ total: number }>(`SELECT count(*)::int AS total FROM expenses x ${where}`, filter.params);
  const limit = filter.param(q.limit);
  const offset = filter.param(pageOffset(q));
  const direction = q.order === "asc" ? "ASC" : "DESC";
  const rows = await query<Row>(`${SELECT} ${where} ORDER BY x.expense_date ${direction}, x.id ${direction} LIMIT ${limit} OFFSET ${offset}`, filter.params);
  return { rows: rows.map(toExpense), pagination: buildPagination(q, count?.total ?? 0) };
}

export async function get(id: number, db?: Queryable): Promise<Expense> {
  const row = await queryOne<Row>(`${SELECT} WHERE x.id = $1`, [id], db);
  if (!row) throw ApiError.notFound("Expense not found");
  return toExpense(row);
}

async function check(expenseDate: string, cowId: number | null, note: string | null, db: Queryable): Promise<void> {
  if (expenseDate > todayInBusinessTz()) {
    throw ApiError.unprocessable("The expense date is in the future", [{ path: "expense_date", message: "Pick today or earlier" }]);
  }
  if (note && PAYROLL_WORDS.test(note)) {
    throw ApiError.unprocessable("Record salary in Payroll, not as an expense", [{ path: "note", message: "Staff pay goes in Payroll" }]);
  }
  if (cowId !== null && !(await queryOne<{ id: number }>("SELECT id FROM cows WHERE id = $1", [cowId], db))) {
    throw ApiError.unprocessable("Cow not found", [{ path: "cow_id", message: "Choose an existing cow" }]);
  }
}

export async function create(input: CreateExpenseInput, user: AuthUser, audit: AuditContext): Promise<Expense> {
  return withTransaction(async (client) => {
    const note = input.note || null;
    await check(input.expense_date, input.cow_id ?? null, note, client);
    const row = await queryOne<{ id: number }>(
      `INSERT INTO expenses (expense_date, category, amount, cow_id, mode, note, recorded_by) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [input.expense_date, input.category, input.amount.toFixed(2), input.cow_id ?? null, input.mode, note, user.id],
      client,
    );
    if (!row) throw new Error("Expense insert returned no row");
    const expense = await get(row.id, client);
    await writeAudit(audit, { action: "expenses.create", entity: "expenses", entityId: row.id, after: expense }, client);
    return expense;
  });
}

export async function update(id: number, input: UpdateExpenseInput, audit: AuditContext): Promise<Expense> {
  return withTransaction(async (client) => {
    await client.query("SELECT id FROM expenses WHERE id = $1 FOR UPDATE", [id]);
    const before = await get(id, client);
    const next = {
      expense_date: input.expense_date ?? before.expense_date,
      category: input.category ?? before.category,
      amount: input.amount ?? before.amount,
      cow_id: input.cow_id === undefined ? before.cow_id : input.cow_id,
      mode: input.mode ?? before.mode,
      note: input.note === undefined ? before.note : input.note || null,
    };
    await check(next.expense_date, next.cow_id, next.note, client);
    await client.query(
      "UPDATE expenses SET expense_date = $2, category = $3, amount = $4, cow_id = $5, mode = $6, note = $7 WHERE id = $1",
      [id, next.expense_date, next.category, next.amount.toFixed(2), next.cow_id, next.mode, next.note],
    );
    const after = await get(id, client);
    await writeAudit(audit, { action: "expenses.update", entity: "expenses", entityId: id, before, after }, client);
    return after;
  });
}

export async function remove(id: number, audit: AuditContext): Promise<void> {
  await withTransaction(async (client) => {
    await client.query("SELECT id FROM expenses WHERE id = $1 FOR UPDATE", [id]);
    const before = await get(id, client);
    await client.query("DELETE FROM expenses WHERE id = $1", [id]);
    await writeAudit(audit, { action: "expenses.delete", entity: "expenses", entityId: id, before }, client);
  });
}
