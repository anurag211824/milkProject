import type { ExpenseCategory, ExpenseCategorySummary, ExpenseDailySummary, ExpenseMonthlySummary } from "@milk/shared";
import { query } from "../../db/query.js";
import { ApiError } from "../../kernel/ApiError.js";
import { addDays, eachDate, endOfMonth, startOfMonth, todayInBusinessTz } from "../../kernel/dates.js";
import { dec, money } from "../../kernel/money.js";

const MAX_DAYS = 370;

function checkRange(start: string, end: string): void {
  if (end < start) throw ApiError.unprocessable("The end date is before the start date", [{ path: "endDate", message: "Pick a later date" }]);
  if (eachDate(start, end).length > MAX_DAYS) throw ApiError.unprocessable("Pick a range of one year or less", [{ path: "startDate", message: "Range too long" }]);
}

async function byCategory(start: string, end: string): Promise<ExpenseCategorySummary["categories"]> {
  const rows = await query<{ category: ExpenseCategory; amount: string; count: number }>(
    `SELECT category, sum(amount) AS amount, count(*)::int AS count FROM expenses
     WHERE expense_date BETWEEN $1 AND $2 GROUP BY category ORDER BY sum(amount) DESC`,
    [start, end],
  );
  return rows.map((row) => ({ category: row.category, amount: money(row.amount), count: row.count }));
}

async function byDay(start: string, end: string): Promise<ExpenseDailySummary["days"]> {
  const rows = await query<{ date: string; amount: string; count: number }>(
    `SELECT expense_date AS date, sum(amount) AS amount, count(*)::int AS count FROM expenses
     WHERE expense_date BETWEEN $1 AND $2 GROUP BY expense_date`,
    [start, end],
  );
  const found = new Map(rows.map((row) => [row.date, row]));
  return eachDate(start, end).map((date) => {
    const row = found.get(date);
    return { date, amount: row ? money(row.amount) : 0, count: row?.count ?? 0 };
  });
}

/** Spending per day, every day in the range (default the last 30 days). */
export async function daily(startDate?: string, endDate?: string): Promise<ExpenseDailySummary> {
  const end = endDate ?? todayInBusinessTz();
  const start = startDate ?? addDays(end, -29);
  checkRange(start, end);
  return { start_date: start, end_date: end, days: await byDay(start, end) };
}

/** One month: total, per category and per day. */
export async function monthly(month?: string): Promise<ExpenseMonthlySummary> {
  const start = month ? `${month}-01` : startOfMonth(todayInBusinessTz());
  const end = endOfMonth(start);
  const categories = await byCategory(start, end);
  const days = (await byDay(start, end)).map(({ date, amount }) => ({ date, amount }));
  return {
    month: start.slice(0, 7),
    total: money(categories.reduce((t, c) => t.plus(c.amount), dec(0))),
    categories,
    days,
  };
}

/** Totals per category for a range (default this month). Staff pay lives in Payroll and is not included. */
export async function byCategories(startDate?: string, endDate?: string): Promise<ExpenseCategorySummary> {
  const today = todayInBusinessTz();
  const start = startDate ?? startOfMonth(endDate ?? today);
  const end = endDate ?? (startDate ? endOfMonth(startDate) : today);
  checkRange(start, end);
  const categories = await byCategory(start, end);
  return {
    start_date: start,
    end_date: end,
    basis: "Farm expenses by category, by expense date. Staff salaries, advances and bonuses are in Payroll and are not counted here.",
    total: money(categories.reduce((t, c) => t.plus(c.amount), dec(0))),
    categories,
  };
}
