import type { DailyPaymentReport, MonthlyPaymentReport, PaymentMode, PaymentSummary } from "@milk/shared";
import { query, queryOne } from "../../db/query.js";
import { endOfMonth, startOfMonth, todayInBusinessTz } from "../../kernel/dates.js";
import { dec, money } from "../../kernel/money.js";
import { listPayments, modeTotals, toPayment, type ModeTotalsRow } from "./payments.repository.js";

type Totals = { cash: number; upi: number; bank: number; total: number; count: number };

function totalsOf(rows: readonly ModeTotalsRow[]): Totals {
  const byMode = (mode: PaymentMode) => rows.filter((r) => r.mode === mode).reduce((t, r) => t.plus(r.amount), dec(0));
  const cash = byMode("cash");
  const upi = byMode("upi");
  const bank = byMode("bank");
  return {
    cash: money(cash),
    upi: money(upi),
    bank: money(bank),
    total: money(cash.plus(upi).plus(bank)),
    count: rows.reduce((n, r) => n + r.count, 0),
  };
}

/** Money received in a range (default this month), by mode; reversed payments are excluded and counted separately. */
export async function summary(startDate?: string, endDate?: string): Promise<PaymentSummary> {
  const today = todayInBusinessTz();
  const start = startDate ?? startOfMonth(today);
  const end = endDate ?? today;
  const rows = await modeTotals(start, end, false);
  const split = await queryOne<{ on_bills: string; advances: string }>(
    `SELECT COALESCE(sum(amount) FILTER (WHERE bill_id IS NOT NULL), 0) AS on_bills,
       COALESCE(sum(amount) FILTER (WHERE bill_id IS NULL), 0) AS advances
     FROM effective_payments WHERE paid_on BETWEEN $1 AND $2`,
    [start, end],
  );
  const reversed = await queryOne<{ count: number; amount: string }>(
    `SELECT count(*)::int AS count, COALESCE(sum(p.amount), 0) AS amount FROM payments p
     JOIN payment_reversals r ON r.payment_id = p.id WHERE p.paid_on BETWEEN $1 AND $2`,
    [start, end],
  );
  return {
    start_date: start,
    end_date: end,
    basis: "Counted by the date the money was received. Reversed payments are excluded from the totals.",
    totals: totalsOf(rows),
    on_bills: money(split?.on_bills ?? "0"),
    advances: money(split?.advances ?? "0"),
    reversed: { count: reversed?.count ?? 0, amount: money(reversed?.amount ?? "0") },
  };
}

/** One day's collections (cash, UPI, bank) and every payment of that day. */
export async function dailyReport(date?: string): Promise<DailyPaymentReport> {
  const day = date ?? todayInBusinessTz();
  const rows = await modeTotals(day, day, false);
  const { rows: payments } = await listPayments({ paidOn: day, order: "asc", page: 1, limit: 1000 });
  return { date: day, totals: totalsOf(rows), payments: payments.map(toPayment) };
}

/** A month's collections day by day. */
export async function monthlyReport(month?: string): Promise<MonthlyPaymentReport> {
  const first = month ? `${month}-01` : startOfMonth(todayInBusinessTz());
  const rows = await modeTotals(first, endOfMonth(first), true);
  const days = [...new Set(rows.map((row) => row.day))].map((day) => ({ date: day, ...totalsOf(rows.filter((row) => row.day === day)) }));
  return { month: first.slice(0, 7), totals: totalsOf(rows), days };
}

/** Bill ids of a customer that are open and latest (used by the receipt and messages). */
export async function latestOpenBillId(customerId: number): Promise<number | null> {
  const rows = await query<{ id: number }>(
    `SELECT b.id FROM bills b WHERE b.customer_id = $1 AND b.bill_status IN ('unpaid', 'partial')
       AND NOT EXISTS (SELECT 1 FROM bills nb WHERE nb.customer_id = b.customer_id AND nb.bill_status <> 'cancelled' AND nb.start_date > b.end_date)
     ORDER BY b.end_date DESC LIMIT 1`,
    [customerId],
  );
  return rows[0]?.id ?? null;
}
