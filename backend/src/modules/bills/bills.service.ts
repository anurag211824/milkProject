import type { Bill, BillRangeQuery, BillsQuery, BillsSummary, Entry, Pagination, Payment } from "@milk/shared";
import { env } from "../../config/env.js";
import { query, queryOne } from "../../db/query.js";
import { ApiError } from "../../kernel/ApiError.js";
import { startOfMonth, todayInBusinessTz } from "../../kernel/dates.js";
import { dec, money, sum } from "../../kernel/money.js";
import { buildPagination } from "../../kernel/pagination.js";
import { ENTRY_SELECT, toEntry, type EntryRow } from "../daily-entries/entries.repository.js";
import { listPayments, toPayment } from "../payments/payments.repository.js";
import { findBill, listBills, OPEN_SQL, toBill, type BillListFilter } from "./bills.repository.js";

type Paged<T> = { rows: T[]; pagination: Pagination };

async function page(filter: BillListFilter): Promise<Paged<Bill>> {
  const today = todayInBusinessTz();
  const { rows, total } = await listBills({ ...filter, today });
  return { rows: rows.map((row) => toBill(row, today)), pagination: buildPagination(filter, total) };
}

export function list(q: BillsQuery): Promise<Paged<Bill>> {
  return page({
    customerId: q.customer_id, state: q.bill_status, search: q.search, startDate: q.startDate, endDate: q.endDate,
    dueBefore: q.dueBefore, order: q.order, page: q.page, limit: q.limit,
  });
}

/** Unpaid and part-paid bills that are still the customer's latest, oldest due first. */
export function outstanding(q: BillsQuery): Promise<Paged<Bill>> {
  return page({ customerId: q.customer_id, search: q.search, state: "open", sort: "due", order: "asc", page: q.page, limit: q.limit });
}

export function overdue(q: BillsQuery): Promise<Paged<Bill>> {
  return page({ customerId: q.customer_id, search: q.search, state: "overdue", sort: "due", order: "asc", page: q.page, limit: q.limit });
}

export async function forCustomer(customerId: number, q: BillsQuery): Promise<Paged<Bill>> {
  const exists = await queryOne<{ id: number }>("SELECT id FROM customers WHERE id = $1", [customerId]);
  if (!exists) throw ApiError.notFound("Customer not found");
  return list({ ...q, customer_id: customerId });
}

export async function get(id: number): Promise<Bill> {
  const row = await findBill(id);
  if (!row) throw ApiError.notFound("Bill not found");
  return toBill(row, todayInBusinessTz());
}

export async function entries(id: number): Promise<Entry[]> {
  await get(id);
  const rows = await query<EntryRow>(`${ENTRY_SELECT} WHERE e.bill_id = $1 ORDER BY e.entry_date, e.session`, [id]);
  return rows.map(toEntry);
}

export async function payments(id: number): Promise<Payment[]> {
  await get(id);
  const { rows } = await listPayments({ billId: id, page: 1, limit: 500 });
  return rows.map(toPayment);
}

interface StatusRow {
  bill_status: "unpaid" | "partial" | "paid" | "cancelled";
  count: number;
  total_charge: string;
  amount_paid: string;
  new_charges: string;
}

/** Totals for bills generated in a range (default this month) plus what is open and overdue right now. */
export async function summary(q: BillRangeQuery): Promise<BillsSummary> {
  const today = todayInBusinessTz();
  const start = q.startDate ?? startOfMonth(today);
  const end = q.endDate ?? today;
  const rows = await query<StatusRow>(
    `SELECT bill_status, count(*)::int AS count, COALESCE(sum(total_charge), 0) AS total_charge,
       COALESCE(sum(amount_paid), 0) AS amount_paid, COALESCE(sum(total_charge - previous_balance), 0) AS new_charges
     FROM bills WHERE (generated_at AT TIME ZONE $3)::date BETWEEN $1 AND $2 GROUP BY bill_status`,
    [start, end, env.BUSINESS_TZ],
  );
  const now = await queryOne<{ outstanding: string; overdue: string; overdue_count: number }>(
    `SELECT COALESCE(sum(b.total_charge - b.amount_paid), 0) AS outstanding,
       COALESCE(sum(b.total_charge - b.amount_paid) FILTER (WHERE b.due_date < $1), 0) AS overdue,
       count(*) FILTER (WHERE b.due_date < $1)::int AS overdue_count
     FROM bills b WHERE ${OPEN_SQL}`,
    [today],
  );
  const pick = (status: StatusRow["bill_status"]) => {
    const row = rows.find((r) => r.bill_status === status);
    const total = dec(row?.total_charge ?? "0");
    const paid = dec(row?.amount_paid ?? "0");
    return {
      count: row?.count ?? 0,
      total_charge: money(total),
      amount_paid: money(paid),
      outstanding: status === "cancelled" ? 0 : money(total.minus(paid)),
    };
  };
  const live = rows.filter((r) => r.bill_status !== "cancelled");
  return {
    start_date: start,
    end_date: end,
    basis:
      "Bills counted by the day they were generated. 'Billed' is new charges (milk + delivery, without carried balances). " +
      "'Outstanding now' and 'overdue now' cover every open bill that is still the customer's latest.",
    by_status: { unpaid: pick("unpaid"), partial: pick("partial"), paid: pick("paid"), cancelled: pick("cancelled") },
    billed: money(sum(live.map((r) => r.new_charges))),
    collected_on_bills: money(sum(live.map((r) => r.amount_paid))),
    outstanding_now: money(now?.outstanding ?? "0"),
    overdue_now: money(now?.overdue ?? "0"),
    overdue_count: now?.overdue_count ?? 0,
  };
}
