import type { Payment, PaymentMode } from "@milk/shared";
import { query, queryOne, type Queryable } from "../../db/query.js";
import { money } from "../../kernel/money.js";
import { pageOffset, SqlFilter } from "../../kernel/pagination.js";

export interface PaymentRow {
  id: number;
  customer_id: number;
  customer_name: string;
  bill_id: number | null;
  bill_number: string | null;
  received_by: number | null;
  received_by_name: string | null;
  amount: string;
  paid_on: string;
  mode: PaymentMode;
  note: string | null;
  is_reversed: boolean;
}

export const PAYMENT_SELECT = `SELECT p.id, p.customer_id, c.name AS customer_name, p.bill_id, b.bill_number,
    p.received_by, e.name AS received_by_name, p.amount, p.paid_on, p.mode, p.note,
    EXISTS (SELECT 1 FROM payment_reversals r WHERE r.payment_id = p.id) AS is_reversed
  FROM payments p JOIN customers c ON c.id = p.customer_id
  LEFT JOIN bills b ON b.id = p.bill_id LEFT JOIN employees e ON e.id = p.received_by`;

export function toPayment(row: PaymentRow): Payment {
  return { ...row, amount: money(row.amount) };
}

export interface PaymentListFilter {
  customerId?: number | undefined;
  billId?: number | undefined;
  receivedBy?: number | undefined;
  mode?: PaymentMode | undefined;
  paidOn?: string | undefined;
  startDate?: string | undefined;
  endDate?: string | undefined;
  reversed?: boolean | undefined;
  /** Advances only: no bill and not reversed. */
  unallocated?: boolean | undefined;
  order?: "asc" | "desc" | undefined;
  page: number;
  limit: number;
}

const REVERSED = "EXISTS (SELECT 1 FROM payment_reversals r WHERE r.payment_id = p.id)";

export async function listPayments(f: PaymentListFilter, db?: Queryable): Promise<{ rows: PaymentRow[]; total: number }> {
  const filter = new SqlFilter();
  if (f.customerId) filter.add("p.customer_id = ?", f.customerId);
  if (f.billId) filter.add("p.bill_id = ?", f.billId);
  if (f.receivedBy) filter.add("p.received_by = ?", f.receivedBy);
  if (f.mode) filter.add("p.mode = ?", f.mode);
  if (f.paidOn) filter.add("p.paid_on = ?::date", f.paidOn);
  if (f.startDate) filter.add("p.paid_on >= ?::date", f.startDate);
  if (f.endDate) filter.add("p.paid_on <= ?::date", f.endDate);
  if (f.reversed === true) filter.raw(REVERSED);
  if (f.reversed === false) filter.raw(`NOT ${REVERSED}`);
  if (f.unallocated) filter.raw(`p.bill_id IS NULL AND NOT ${REVERSED}`);
  const where = filter.where();
  const count = await queryOne<{ total: number }>(`SELECT count(*)::int AS total FROM payments p ${where}`, filter.params, db);
  const limit = filter.param(f.limit);
  const offset = filter.param(pageOffset(f));
  const direction = f.order === "asc" ? "ASC" : "DESC";
  const rows = await query<PaymentRow>(
    `${PAYMENT_SELECT} ${where} ORDER BY p.paid_on ${direction}, p.id ${direction} LIMIT ${limit} OFFSET ${offset}`,
    filter.params,
    db,
  );
  return { rows, total: count?.total ?? 0 };
}

export function findPayment(id: number, db?: Queryable): Promise<PaymentRow | undefined> {
  return queryOne<PaymentRow>(`${PAYMENT_SELECT} WHERE p.id = $1`, [id], db);
}

export async function insertPayment(
  values: { customer_id: number; bill_id: number | null; received_by: number; amount: number; paid_on: string; mode: PaymentMode; note: string | null },
  db: Queryable,
): Promise<number> {
  const row = await queryOne<{ id: number }>(
    `INSERT INTO payments (customer_id, bill_id, received_by, amount, paid_on, mode, note)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
    [values.customer_id, values.bill_id, values.received_by, values.amount.toFixed(2), values.paid_on, values.mode, values.note],
    db,
  );
  if (!row) throw new Error("Payment insert returned no row");
  return row.id;
}

export interface ModeTotalsRow {
  mode: PaymentMode;
  count: number;
  amount: string;
}

/** Effective (not reversed) payments grouped by mode, optionally by day. */
export function modeTotals(start: string, end: string, byDay: boolean): Promise<(ModeTotalsRow & { day: string })[]> {
  return query(
    `SELECT ${byDay ? "paid_on::text" : "''"} AS day, mode, count(*)::int AS count, COALESCE(sum(amount), 0) AS amount
     FROM effective_payments WHERE paid_on BETWEEN $1 AND $2 GROUP BY 1, mode ORDER BY 1`,
    [start, end],
  );
}
