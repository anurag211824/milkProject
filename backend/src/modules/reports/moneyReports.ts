import type { BillStatus, ExpenseCategory, PaymentMode } from "@milk/shared";
import { query, queryOne } from "../../db/query.js";
import { env } from "../../config/env.js";
import { ApiError } from "../../kernel/ApiError.js";
import { eachDate, endOfMonth } from "../../kernel/dates.js";
import { dec, litres, money } from "../../kernel/money.js";
import { SUPERSEDED_SQL } from "../bills/bills.repository.js";
import { customerLedger } from "../customers/ledger.js";
import { openBills } from "../dashboard/charts.service.js";
import { modeTotals } from "../payments/payments.repository.js";
import { col, MODE_LABEL, stat, type ReportBuilder } from "./reportKit.js";

const sumOf = <T>(rows: readonly T[], pick: (row: T) => string | number) => rows.reduce((t, r) => t.plus(pick(r)), dec(0));

export const EXPENSE_LABEL: Readonly<Record<ExpenseCategory, string>> = {
  feed: "Feed", medicine: "Medicine", vet: "Vet", electricity: "Electricity", transport: "Transport", maintenance: "Repairs", other: "Other",
};
const BILL_STATUS_LABEL: Readonly<Record<BillStatus, string>> = { unpaid: "Unpaid", partial: "Part paid", paid: "Paid", cancelled: "Cancelled" };

export const sales: ReportBuilder = async ({ period }) => {
  const rows = await query<{ day: string; morning: string; evening: string; amount: string; customers: number }>(
    `SELECT entry_date::text AS day,
       COALESCE(sum(milk_quantity) FILTER (WHERE session = 'morning'), 0) AS morning,
       COALESCE(sum(milk_quantity) FILTER (WHERE session = 'evening'), 0) AS evening,
       sum(amount) AS amount, count(DISTINCT customer_id)::int AS customers
     FROM daily_entries WHERE entry_date BETWEEN $1 AND $2 AND status = 'present' GROUP BY entry_date`,
    [period.start, period.end],
  );
  const found = new Map(rows.map((r) => [r.day, r]));
  const totalLitres = sumOf(rows, (r) => dec(r.morning).plus(r.evening).toString());
  const totalAmount = sumOf(rows, (r) => r.amount);
  const days = eachDate(period.start, period.end).length;
  return {
    basis: "Milk given to customers from the daily register (litres × the rate on that day), by date, billed or not. Delivery charges are not included.",
    summary: [
      stat("Milk given", litres(totalLitres), "litres"),
      stat("Value", money(totalAmount), "money"),
      stat("Average a day", money(totalAmount.div(days)), "money"),
    ],
    columns: [
      col("date", "Date", "date"), col("morning", "Morning", "litres"), col("evening", "Evening", "litres"),
      col("litres", "Total", "litres"), col("customers", "Customers", "number"), col("amount", "Value", "money"),
    ],
    rows: eachDate(period.start, period.end).map((date) => {
      const row = found.get(date);
      const morning = dec(row?.morning ?? "0");
      const evening = dec(row?.evening ?? "0");
      return { date, morning: litres(morning), evening: litres(evening), litres: litres(morning.plus(evening)), customers: row?.customers ?? 0, amount: money(row?.amount ?? "0") };
    }),
  };
};

export const collections: ReportBuilder = async ({ period }) => {
  const rows = await modeTotals(period.start, period.end, true);
  const amount = (keep: (row: (typeof rows)[number]) => boolean) => money(sumOf(rows.filter(keep), (r) => r.amount));
  const reversed = await queryOne<{ amount: string }>(
    `SELECT COALESCE(sum(p.amount), 0) AS amount FROM payments p JOIN payment_reversals r ON r.payment_id = p.id WHERE p.paid_on BETWEEN $1 AND $2`,
    [period.start, period.end],
  );
  const modes: PaymentMode[] = ["cash", "upi", "bank"];
  return {
    basis: "Money received, by the date it was received. Reversed payments are left out.",
    summary: [
      stat("Received", amount(() => true), "money"),
      ...modes.map((mode) => stat(MODE_LABEL[mode], amount((r) => r.mode === mode), "money")),
      stat("Reversed (left out)", money(reversed?.amount ?? "0"), "money"),
    ],
    columns: [col("date", "Date", "date"), col("cash", "Cash", "money"), col("upi", "UPI", "money"), col("bank", "Bank", "money"), col("payments", "Payments", "number"), col("total", "Total", "money")],
    rows: eachDate(period.start, period.end).map((date) => ({
      date,
      cash: amount((r) => r.day === date && r.mode === "cash"),
      upi: amount((r) => r.day === date && r.mode === "upi"),
      bank: amount((r) => r.day === date && r.mode === "bank"),
      payments: rows.filter((r) => r.day === date).reduce((n, r) => n + r.count, 0),
      total: amount((r) => r.day === date),
    })),
  };
};

export const outstanding: ReportBuilder = async () => {
  const bills = await openBills();
  const phones = await query<{ id: number; whatsapp_no: string }>("SELECT id, whatsapp_no FROM customers WHERE id = ANY($1::int[])", [bills.map((b) => b.customer_id)]);
  const phone = new Map(phones.map((p) => [p.id, p.whatsapp_no]));
  const sorted = [...bills].sort((a, b) => b.days_overdue - a.days_overdue || dec(b.balance).comparedTo(a.balance));
  return {
    basis: "Open bills (unpaid or part paid) that are still each customer's latest, as of today. Advances not yet used are not subtracted.",
    summary: [
      stat("To collect", money(sumOf(bills, (b) => b.balance)), "money"),
      stat("Overdue", money(sumOf(bills.filter((b) => b.days_overdue > 0), (b) => b.balance)), "money"),
      stat("Customers", new Set(bills.map((b) => b.customer_id)).size, "number"),
    ],
    columns: [
      col("customer_name", "Customer", "text", { to: "customers", id_key: "customer_id" }), col("phone", "WhatsApp", "text"),
      col("bill_number", "Bill", "text", { to: "bills", id_key: "bill_id" }), col("due_date", "Due", "date"),
      col("days_overdue", "Days late", "number"), col("balance", "Balance", "money"),
    ],
    rows: sorted.map((b) => ({
      customer_id: b.customer_id, customer_name: b.customer_name, phone: phone.get(b.customer_id) ?? null, bill_id: b.bill_id,
      bill_number: b.bill_number, due_date: b.due_date, days_overdue: b.days_overdue, balance: money(b.balance),
    })),
  };
};

export const billing: ReportBuilder = async ({ period }) => {
  const rows = await query<{
    id: number; bill_number: string; customer_id: number; customer_name: string; start_date: string; end_date: string; total_milk: string;
    new_charges: string; previous_balance: string; total_charge: string; amount_paid: string; bill_status: BillStatus; superseded: boolean;
  }>(
    `SELECT b.id, b.bill_number, b.customer_id, c.name AS customer_name, b.start_date, b.end_date, b.total_milk,
       (b.milk_charge + b.delivery_charge) AS new_charges, b.previous_balance, b.total_charge, b.amount_paid, b.bill_status,
       ${SUPERSEDED_SQL} AS superseded
     FROM bills b JOIN customers c ON c.id = b.customer_id
     WHERE (b.generated_at AT TIME ZONE $3)::date BETWEEN $1 AND $2 ORDER BY b.generated_at, b.id`,
    [period.start, period.end, env.BUSINESS_TZ],
  );
  const live = rows.filter((r) => r.bill_status !== "cancelled");
  const balance = (r: (typeof rows)[number]) => (r.bill_status === "cancelled" || r.superseded ? dec(0) : dec(r.total_charge).minus(r.amount_paid));
  return {
    basis: "Bills by the day they were made. 'New charges' is milk plus delivery for the bill's own period. A bill whose balance moved into a later bill shows 0 balance (it is collected on the newer bill).",
    summary: [
      stat("Bills", live.length, "number"),
      stat("New charges", money(sumOf(live, (r) => r.new_charges)), "money"),
      stat("Paid on these bills", money(sumOf(live, (r) => r.amount_paid)), "money"),
      stat("Still due", money(live.reduce((t, r) => t.plus(balance(r)), dec(0))), "money"),
    ],
    columns: [
      col("bill_number", "Bill", "text", { to: "bills", id_key: "bill_id" }), col("customer_name", "Customer", "text", { to: "customers", id_key: "customer_id" }),
      col("start_date", "From", "date"), col("end_date", "To", "date"), col("litres", "Milk", "litres"), col("new_charges", "New charges", "money"),
      col("previous_balance", "Earlier balance", "money"), col("total", "Total", "money"), col("paid", "Paid", "money"), col("balance", "Balance", "money"),
      col("status", "Status", "text"),
    ],
    rows: rows.map((r) => ({
      bill_id: r.id, bill_number: r.bill_number, customer_id: r.customer_id, customer_name: r.customer_name, start_date: r.start_date,
      end_date: r.end_date, litres: litres(r.total_milk), new_charges: money(r.new_charges), previous_balance: money(r.previous_balance),
      total: money(r.total_charge), paid: money(r.amount_paid), balance: money(balance(r)),
      status: r.superseded && r.bill_status !== "cancelled" ? "Moved to next bill" : BILL_STATUS_LABEL[r.bill_status],
    })),
  };
};

export const customerWiseSales: ReportBuilder = async ({ period }) => {
  const rows = await query<{ customer_id: number; customer_name: string; litres: string; amount: string; days: number; absent: number }>(
    `SELECT c.id AS customer_id, c.name AS customer_name, COALESCE(sum(e.milk_quantity), 0) AS litres, COALESCE(sum(e.amount), 0) AS amount,
       count(DISTINCT e.entry_date) FILTER (WHERE e.status = 'present')::int AS days, count(*) FILTER (WHERE e.status = 'absent')::int AS absent
     FROM daily_entries e JOIN customers c ON c.id = e.customer_id
     WHERE e.entry_date BETWEEN $1 AND $2 GROUP BY c.id ORDER BY sum(e.amount) DESC, c.name`,
    [period.start, period.end],
  );
  return {
    basis: "Milk given to each customer from the daily register, by date, billed or not. Delivery charges are not included.",
    summary: [
      stat("Customers", rows.length, "number"),
      stat("Milk given", litres(sumOf(rows, (r) => r.litres)), "litres"),
      stat("Value", money(sumOf(rows, (r) => r.amount)), "money"),
    ],
    columns: [
      col("customer_name", "Customer", "text", { to: "customers", id_key: "customer_id" }), col("days", "Days taken", "number"),
      col("absent", "Sessions missed", "number"), col("litres", "Milk", "litres"), col("per_day", "Litres a day", "litres"), col("amount", "Value", "money"),
    ],
    rows: rows.map((r) => ({
      customer_id: r.customer_id, customer_name: r.customer_name, days: r.days, absent: r.absent, litres: litres(r.litres),
      per_day: r.days === 0 ? 0 : litres(dec(r.litres).div(r.days)), amount: money(r.amount),
    })),
  };
};

export const customerLedgerReport: ReportBuilder = async ({ query: q, period }) => {
  if (!q.customer_id) throw ApiError.unprocessable("Choose a customer", [{ path: "customer_id", message: "Choose a customer" }]);
  const customer = await queryOne<{ name: string }>("SELECT name FROM customers WHERE id = $1", [q.customer_id]);
  if (!customer) throw ApiError.notFound("Customer not found");
  const ledger = await customerLedger(q.customer_id, period.start, period.end);
  return {
    subtitle: customer.name,
    basis: ledger.basis,
    summary: [
      stat("Opening balance", ledger.opening_balance, "money"),
      stat("Billed", money(sumOf(ledger.rows, (r) => r.debit)), "money"),
      stat("Paid", money(sumOf(ledger.rows, (r) => r.credit)), "money"),
      stat("Closing balance", ledger.closing_balance, "money"),
      stat("Not billed yet", ledger.unbilled.amount, "money"),
    ],
    columns: [
      col("date", "Date", "date"), col("description", "What", "text"), col("reference", "Bill", "text"),
      col("debit", "Charge", "money"), col("credit", "Paid", "money"), col("balance", "Balance", "money"),
    ],
    rows: ledger.rows.map((r) => ({ date: r.date, description: r.description, reference: r.reference, debit: r.debit, credit: r.credit, balance: r.balance })),
  };
};

/** Months that overlap the period, each clipped to it. */
function monthsIn(start: string, end: string): { month: string; start: string; end: string }[] {
  const months: { month: string; start: string; end: string }[] = [];
  let first = `${start.slice(0, 7)}-01`;
  while (first <= end) {
    const last = endOfMonth(first);
    months.push({ month: first.slice(0, 7), start: first < start ? start : first, end: last > end ? end : last });
    const [y = 0, m = 0] = first.split("-").map(Number);
    first = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
  }
  return months;
}

export const profitLoss: ReportBuilder = async ({ period }) => {
  const sales = await query<{ month: string; amount: string }>(
    `SELECT to_char(entry_date, 'YYYY-MM') AS month, sum(amount) AS amount FROM daily_entries
     WHERE entry_date BETWEEN $1 AND $2 AND status = 'present' GROUP BY 1`,
    [period.start, period.end],
  );
  // Delivery is earned once per date with a completed home delivery, at the rate of the plan covering that date (as on bills).
  const delivery = await query<{ month: string; amount: string }>(
    `SELECT to_char(d.day, 'YYYY-MM') AS month, COALESCE(sum(p.delivery_charge_per_day), 0) AS amount
     FROM (SELECT DISTINCT customer_id, entry_date AS day FROM daily_entries
           WHERE entry_date BETWEEN $1 AND $2 AND status = 'present' AND fulfillment_mode = 'home_delivery' AND delivered_at IS NOT NULL) d
     JOIN customer_plans p ON p.customer_id = d.customer_id AND p.start_date <= d.day AND (p.end_date IS NULL OR p.end_date >= d.day)
     GROUP BY 1`,
    [period.start, period.end],
  );
  const expenses = await query<{ month: string; amount: string }>(
    "SELECT to_char(expense_date, 'YYYY-MM') AS month, sum(amount) AS amount FROM expenses WHERE expense_date BETWEEN $1 AND $2 GROUP BY 1",
    [period.start, period.end],
  );
  const staff = await query<{ month: string; amount: string }>(
    "SELECT to_char(paid_on, 'YYYY-MM') AS month, sum(amount) AS amount FROM employee_payments WHERE paid_on BETWEEN $1 AND $2 GROUP BY 1",
    [period.start, period.end],
  );
  const pick = (rows: readonly { month: string; amount: string }[], month: string) => dec(rows.find((r) => r.month === month)?.amount ?? "0");
  const rows = monthsIn(period.start, period.end).map(({ month, start, end }) => {
    const income = pick(sales, month).plus(pick(delivery, month));
    const costs = pick(expenses, month).plus(pick(staff, month));
    return {
      month, start_date: start, end_date: end, milk_sales: money(pick(sales, month)), delivery: money(pick(delivery, month)), income: money(income),
      expenses: money(pick(expenses, month)), staff: money(pick(staff, month)), profit: money(income.minus(costs)),
    };
  });
  const total = (key: "income" | "expenses" | "staff" | "profit") => money(rows.reduce((t, r) => t.plus(r[key]), dec(0)));
  const collected = await queryOne<{ amount: string }>("SELECT COALESCE(sum(amount), 0) AS amount FROM effective_payments WHERE paid_on BETWEEN $1 AND $2", [period.start, period.end]);
  return {
    basis:
      "Income = milk given (register value, by date) + delivery charges earned (one charge per day with a completed home delivery, as on bills). " +
      "Costs = expenses by expense date + staff pay (salary, advances, bonuses) by the day it was paid. Money actually received is shown for comparison.",
    summary: [
      stat("Income", total("income"), "money"),
      stat("Expenses", total("expenses"), "money"),
      stat("Staff pay", total("staff"), "money"),
      stat("Profit", total("profit"), "money"),
      stat("Money received", money(collected?.amount ?? "0"), "money"),
    ],
    columns: [
      col("month", "Month", "month"), col("milk_sales", "Milk sales", "money"), col("delivery", "Delivery charges", "money"), col("income", "Income", "money"),
      col("expenses", "Expenses", "money"), col("staff", "Staff pay", "money"), col("profit", "Profit", "money"),
    ],
    rows,
  };
};

export const expenses: ReportBuilder = async ({ period }) => {
  const rows = await query<{
    id: number; expense_date: string; category: ExpenseCategory; amount: string; cow_id: number | null; cow_name: string | null;
    mode: PaymentMode; note: string | null; recorded_by_name: string | null;
  }>(
    `SELECT x.id, x.expense_date, x.category, x.amount, x.cow_id, c.name AS cow_name, x.mode, x.note, e.name AS recorded_by_name
     FROM expenses x LEFT JOIN cows c ON c.id = x.cow_id LEFT JOIN employees e ON e.id = x.recorded_by
     WHERE x.expense_date BETWEEN $1 AND $2 ORDER BY x.expense_date, x.id`,
    [period.start, period.end],
  );
  const categories = [...new Set(rows.map((r) => r.category))]
    .map((category) => ({ category, amount: sumOf(rows.filter((r) => r.category === category), (r) => r.amount) }))
    .sort((a, b) => b.amount.comparedTo(a.amount));
  return {
    basis: "Farm expenses by expense date. Staff pay is in the payroll report, not here.",
    summary: [stat("Total spent", money(sumOf(rows, (r) => r.amount)), "money"), ...categories.map((c) => stat(EXPENSE_LABEL[c.category], money(c.amount), "money"))],
    columns: [
      col("date", "Date", "date"), col("category", "For", "text"), col("cow_name", "Cow", "text", { to: "cows", id_key: "cow_id" }),
      col("amount", "Amount", "money"), col("mode", "Paid by", "text"), col("note", "Note", "text"), col("entered_by", "Entered by", "text"),
    ],
    rows: rows.map((r) => ({
      date: r.expense_date, category: EXPENSE_LABEL[r.category], cow_id: r.cow_id, cow_name: r.cow_name, amount: money(r.amount),
      mode: MODE_LABEL[r.mode], note: r.note, entered_by: r.recorded_by_name,
    })),
  };
};

