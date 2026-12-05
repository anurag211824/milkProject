import type {
  DashboardCollections, DashboardExpenses, DashboardMilkProduction, DashboardMilkSales, DashboardOutstanding, DashboardSales,
  ExpenseCategory, PaymentMode,
} from "@milk/shared";
import { query, queryOne } from "../../db/query.js";
import { daysInclusive, eachDate, todayInBusinessTz } from "../../kernel/dates.js";
import { dec, litres, money } from "../../kernel/money.js";
import { OPEN_SQL } from "../bills/bills.repository.js";
import { modeTotals } from "../payments/payments.repository.js";

/** Value of milk given to customers (present register entries), per day. */
export async function sales(start: string, end: string): Promise<DashboardSales> {
  const rows = await query<{ day: string; litres: string; amount: string }>(
    `SELECT entry_date::text AS day, sum(milk_quantity) AS litres, sum(amount) AS amount FROM daily_entries
     WHERE entry_date BETWEEN $1 AND $2 AND status = 'present' GROUP BY entry_date`,
    [start, end],
  );
  const found = new Map(rows.map((row) => [row.day, row]));
  const days = eachDate(start, end).map((date) => {
    const row = found.get(date);
    return { date, litres: litres(row?.litres ?? "0"), amount: money(row?.amount ?? "0") };
  });
  return {
    start_date: start,
    end_date: end,
    basis: "Milk given to customers from the daily register (litres × the rate on that day), by delivery date, billed or not. Delivery charges are added on bills.",
    total_amount: money(rows.reduce((t, r) => t.plus(r.amount), dec(0))),
    total_litres: litres(rows.reduce((t, r) => t.plus(r.litres), dec(0))),
    days,
  };
}

type SessionDay = DashboardMilkProduction["days"][number];

function bySessionDay(start: string, end: string, rows: readonly { day: string; morning: string; evening: string }[]): SessionDay[] {
  const found = new Map(rows.map((row) => [row.day, row]));
  return eachDate(start, end).map((date) => {
    const row = found.get(date);
    const morning = dec(row?.morning ?? "0");
    const evening = dec(row?.evening ?? "0");
    return { date, morning: litres(morning), evening: litres(evening), litres: litres(morning.plus(evening)) };
  });
}

/** Litres milked per day and session. */
export async function milkProduction(start: string, end: string): Promise<DashboardMilkProduction> {
  const rows = await query<{ day: string; morning: string; evening: string }>(
    `SELECT record_date::text AS day,
       COALESCE(sum(quantity_liters) FILTER (WHERE session = 'morning'), 0) AS morning,
       COALESCE(sum(quantity_liters) FILTER (WHERE session = 'evening'), 0) AS evening
     FROM daily_milk_records WHERE record_date BETWEEN $1 AND $2 GROUP BY record_date`,
    [start, end],
  );
  const days = bySessionDay(start, end, rows);
  const total = days.reduce((t, d) => t.plus(d.litres), dec(0));
  const recorded = days.filter((d) => d.litres > 0);
  const best = recorded.reduce<SessionDay | null>((top, d) => (top === null || d.litres > top.litres ? d : top), null);
  return {
    start_date: start,
    end_date: end,
    total: litres(total),
    average_per_day: recorded.length === 0 ? 0 : litres(total.div(recorded.length)),
    best_day: best ? { date: best.date, litres: best.litres } : null,
    days,
  };
}

/** Litres given to customers per day and session, split by home delivery and pickup. */
export async function milkSales(start: string, end: string): Promise<DashboardMilkSales> {
  const rows = await query<{ day: string; morning: string; evening: string }>(
    `SELECT entry_date::text AS day,
       COALESCE(sum(milk_quantity) FILTER (WHERE session = 'morning'), 0) AS morning,
       COALESCE(sum(milk_quantity) FILTER (WHERE session = 'evening'), 0) AS evening
     FROM daily_entries WHERE entry_date BETWEEN $1 AND $2 AND status = 'present' GROUP BY entry_date`,
    [start, end],
  );
  const split = await queryOne<{ home: string; pickup: string }>(
    `SELECT COALESCE(sum(milk_quantity) FILTER (WHERE fulfillment_mode = 'home_delivery'), 0) AS home,
       COALESCE(sum(milk_quantity) FILTER (WHERE fulfillment_mode = 'pickup'), 0) AS pickup
     FROM daily_entries WHERE entry_date BETWEEN $1 AND $2 AND status = 'present'`,
    [start, end],
  );
  const days = bySessionDay(start, end, rows);
  return {
    start_date: start,
    end_date: end,
    total_litres: litres(days.reduce((t, d) => t.plus(d.litres), dec(0))),
    home_delivery_litres: litres(split?.home ?? "0"),
    pickup_litres: litres(split?.pickup ?? "0"),
    days,
  };
}

/** Money received per day by mode (reversed payments excluded). */
export async function collections(start: string, end: string): Promise<DashboardCollections> {
  const rows = await modeTotals(start, end, true);
  const amount = (keep: (row: (typeof rows)[number]) => boolean) => money(rows.filter(keep).reduce((t, r) => t.plus(r.amount), dec(0)));
  const modes: PaymentMode[] = ["cash", "upi", "bank"];
  const day = (date: string) => {
    const [cash, upi, bank] = modes.map((mode) => amount((r) => r.day === date && r.mode === mode));
    return { date, cash: cash ?? 0, upi: upi ?? 0, bank: bank ?? 0, total: amount((r) => r.day === date) };
  };
  return {
    start_date: start,
    end_date: end,
    totals: {
      cash: amount((r) => r.mode === "cash"), upi: amount((r) => r.mode === "upi"), bank: amount((r) => r.mode === "bank"),
      total: amount(() => true), count: rows.reduce((n, r) => n + r.count, 0),
    },
    days: eachDate(start, end).map(day),
  };
}

interface OpenBillRow {
  customer_id: number;
  customer_name: string;
  bill_id: number;
  bill_number: string;
  due_date: string;
  balance: string;
}

/** Every open bill that is still the customer's latest, with the amount left and how late it is. */
export async function openBills(): Promise<(OpenBillRow & { days_overdue: number })[]> {
  const today = todayInBusinessTz();
  const rows = await query<OpenBillRow>(
    `SELECT b.customer_id, c.name AS customer_name, b.id AS bill_id, b.bill_number, b.due_date, (b.total_charge - b.amount_paid) AS balance
     FROM bills b JOIN customers c ON c.id = b.customer_id WHERE ${OPEN_SQL} ORDER BY b.due_date, c.name`,
  );
  return rows.map((row) => ({ ...row, days_overdue: row.due_date < today ? daysInclusive(row.due_date, today) - 1 : 0 }));
}

/** What customers owe right now, aged by how late it is, with the biggest balances first. */
export async function outstanding(): Promise<DashboardOutstanding> {
  const bills = await openBills();
  const total = (keep: (row: (typeof bills)[number]) => boolean) => money(bills.filter(keep).reduce((t, r) => t.plus(r.balance), dec(0)));
  return {
    as_of: todayInBusinessTz(),
    basis: "Open bills (unpaid or part paid) that are still each customer's latest. Advances not yet used are not subtracted.",
    total: total(() => true),
    overdue: total((r) => r.days_overdue > 0),
    customers: new Set(bills.map((b) => b.customer_id)).size,
    ageing: {
      not_due: total((r) => r.days_overdue === 0),
      days_1_30: total((r) => r.days_overdue >= 1 && r.days_overdue <= 30),
      days_31_60: total((r) => r.days_overdue >= 31 && r.days_overdue <= 60),
      over_60: total((r) => r.days_overdue > 60),
    },
    top: [...bills]
      .sort((a, b) => dec(b.balance).comparedTo(a.balance) || b.days_overdue - a.days_overdue)
      .slice(0, 10)
      .map((row) => ({ ...row, balance: money(row.balance) })),
  };
}

/** Farm expenses by category plus staff pay, by the date the money went out. */
export async function expenses(start: string, end: string): Promise<DashboardExpenses> {
  const rows = await query<{ category: ExpenseCategory; amount: string }>(
    "SELECT category, sum(amount) AS amount FROM expenses WHERE expense_date BETWEEN $1 AND $2 GROUP BY category ORDER BY sum(amount) DESC",
    [start, end],
  );
  const staff = await queryOne<{ amount: string }>("SELECT COALESCE(sum(amount), 0) AS amount FROM employee_payments WHERE paid_on BETWEEN $1 AND $2", [start, end]);
  const farm = rows.reduce((t, r) => t.plus(r.amount), dec(0));
  return {
    start_date: start,
    end_date: end,
    basis: "Expenses by expense date and staff pay (salary, advances, bonuses) by the day it was paid.",
    expenses: money(farm),
    staff_paid: money(staff?.amount ?? "0"),
    total: money(farm.plus(staff?.amount ?? "0")),
    categories: rows.map((row) => ({ category: row.category, amount: money(row.amount) })),
  };
}
