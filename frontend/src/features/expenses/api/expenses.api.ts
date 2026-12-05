import {
  expenseMonthlySummarySchema, expenseSchema,
  type CreateExpenseInput, type Expense, type ExpenseCategory, type ExpenseMonthlySummary, type Pagination,
} from "@milk/shared";
import { queryOptions } from "@tanstack/react-query";
import { http, apiGet, apiList, apiSend } from "../../../lib/axios";
import { addDaysIso } from "../../../lib/dates";

function monthRange(month: string): { startDate: string; endDate: string } {
  const [year = 1970, mon = 1] = month.split("-").map(Number);
  const next = mon === 12 ? `${year + 1}-01-01` : `${year}-${String(mon + 1).padStart(2, "0")}-01`;
  return { startDate: `${month}-01`, endDate: addDaysIso(next, -1) };
}

export function fetchExpenses(month: string, category: ExpenseCategory | null, page: number): Promise<{ rows: Expense[]; pagination: Pagination }> {
  return apiList("/expenses", expenseSchema, { ...monthRange(month), category: category ?? undefined, page, limit: 50 });
}

export const fetchExpenseMonth = (month: string): Promise<ExpenseMonthlySummary> =>
  apiGet("/expenses/monthly-summary", expenseMonthlySummarySchema, { params: { month } });

export const createExpense = (input: CreateExpenseInput): Promise<Expense> => apiSend("post", "/expenses", input, expenseSchema);

/** DELETE answers 204 with no body, so there is nothing to parse. */
export async function deleteExpense(id: number): Promise<void> {
  await http.delete(`/expenses/${id}`);
}

export const expenseKeys = {
  all: ["expenses"] as const,
  list: (month: string, category: ExpenseCategory | null, page: number) => ["expenses", "list", month, category, page] as const,
  month: (month: string) => ["expenses", "month", month] as const,
};

export const expensesQuery = (month: string, category: ExpenseCategory | null, page: number) =>
  queryOptions({ queryKey: expenseKeys.list(month, category, page), queryFn: () => fetchExpenses(month, category, page) });

export const expenseMonthQuery = (month: string) => queryOptions({ queryKey: expenseKeys.month(month), queryFn: () => fetchExpenseMonth(month) });
