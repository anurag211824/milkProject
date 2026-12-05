import type { Session } from "@milk/shared";
import { query, queryOne, type Queryable } from "../../db/query.js";
import type { BillableEntry } from "./billCalculator.js";

/** Unbilled entries of a customer in the period, locked so nobody bills or edits them meanwhile. */
export async function eligibleEntries(customerId: number, start: string, end: string, db: Queryable): Promise<BillableEntry[]> {
  return query<BillableEntry>(
    `SELECT id, entry_date, status, milk_quantity, amount, fulfillment_mode, (delivered_at IS NOT NULL) AS delivered
     FROM daily_entries WHERE customer_id = $1 AND entry_date BETWEEN $2 AND $3 AND bill_id IS NULL
     ORDER BY entry_date, session FOR UPDATE`,
    [customerId, start, end],
    db,
  );
}

/** Delivery charge per day, from the plan that covered each day of the period. */
export async function deliveryChargesByDay(customerId: number, start: string, end: string, db: Queryable): Promise<Map<string, string>> {
  const rows = await query<{ day: string; charge: string }>(
    `SELECT d::date::text AS day, p.delivery_charge_per_day AS charge
     FROM generate_series($2::date, $3::date, interval '1 day') d
     JOIN customer_plans p ON p.customer_id = $1 AND p.start_date <= d::date AND (p.end_date IS NULL OR p.end_date >= d::date)`,
    [customerId, start, end],
    db,
  );
  return new Map(rows.map((row) => [row.day, row.charge]));
}

export interface PreviousBill {
  id: number;
  bill_number: string;
  end_date: string;
  outstanding: string;
}

/** The customer's most recent non-cancelled bill that ended before a date (its balance carries forward). */
export function previousBill(customerId: number, before: string, db: Queryable): Promise<PreviousBill | undefined> {
  return queryOne<PreviousBill>(
    `SELECT id, bill_number, end_date, (total_charge - amount_paid) AS outstanding FROM bills
     WHERE customer_id = $1 AND bill_status <> 'cancelled' AND end_date < $2::date
     ORDER BY end_date DESC, id DESC LIMIT 1`,
    [customerId, before],
    db,
  );
}

/** The customer's latest non-cancelled bill (bills must follow each other in date order). */
export function latestBill(customerId: number, db: Queryable): Promise<{ bill_number: string; start_date: string; end_date: string } | undefined> {
  return queryOne(
    `SELECT bill_number, start_date, end_date FROM bills WHERE customer_id = $1 AND bill_status <> 'cancelled'
     ORDER BY end_date DESC, id DESC LIMIT 1`,
    [customerId],
    db,
  );
}

export async function earliestUnbilledDate(customerId: number, after: string | null, db: Queryable): Promise<string | null> {
  const row = await queryOne<{ day: string | null }>(
    `SELECT min(entry_date)::text AS day FROM daily_entries
     WHERE customer_id = $1 AND bill_id IS NULL AND ($2::date IS NULL OR entry_date > $2::date)`,
    [customerId, after],
    db,
  );
  return row?.day ?? null;
}

export async function countUnbilledBefore(customerId: number, date: string, db: Queryable): Promise<number> {
  const row = await queryOne<{ count: number }>(
    "SELECT count(*)::int AS count FROM daily_entries WHERE customer_id = $1 AND bill_id IS NULL AND entry_date < $2::date",
    [customerId, date],
    db,
  );
  return row?.count ?? 0;
}

/** Expected sessions (plan covers the day, planned litres above 0) with no entry at all. */
export function missingSessions(customerId: number, start: string, end: string, db: Queryable) {
  return query<{ day: string; session: Session }>(
    `SELECT d::date::text AS day, s.session
     FROM generate_series($2::date, $3::date, interval '1 day') d
     CROSS JOIN unnest(ARRAY['morning', 'evening']) AS s(session)
     JOIN customer_plans p ON p.customer_id = $1 AND p.start_date <= d::date AND (p.end_date IS NULL OR p.end_date >= d::date)
     WHERE (CASE WHEN s.session = 'morning' THEN p.morning_qty ELSE p.evening_qty END) > 0
       AND NOT EXISTS (SELECT 1 FROM daily_entries e WHERE e.customer_id = $1 AND e.entry_date = d::date AND e.session = s.session)
     ORDER BY 1, 2`,
    [customerId, start, end],
    db,
  );
}

/** Next number for the month: MILK-YYYY-MM-NNN. Call inside the transaction; the advisory lock serialises it. */
export async function nextBillNumber(yearMonth: string, db: Queryable): Promise<string> {
  const prefix = `MILK-${yearMonth}-`;
  await db.query("SELECT pg_advisory_xact_lock(hashtext($1))", [prefix]);
  const row = await queryOne<{ last: number | null }>(
    "SELECT max(split_part(bill_number, '-', 4)::int) AS last FROM bills WHERE bill_number LIKE $1 || '%'",
    [prefix],
    db,
  );
  return `${prefix}${String((row?.last ?? 0) + 1).padStart(3, "0")}`;
}

export interface NewBill {
  customer_id: number;
  bill_number: string;
  start_date: string;
  end_date: string;
  total_milk: string;
  milk_charge: string;
  delivery_charge: string;
  previous_balance: string;
  total_charge: string;
  due_date: string;
}

export async function insertBill(bill: NewBill, db: Queryable): Promise<number> {
  const row = await queryOne<{ id: number }>(
    `INSERT INTO bills (customer_id, bill_number, start_date, end_date, total_milk, milk_charge, delivery_charge,
       previous_balance, total_charge, due_date)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
    [bill.customer_id, bill.bill_number, bill.start_date, bill.end_date, bill.total_milk, bill.milk_charge,
      bill.delivery_charge, bill.previous_balance, bill.total_charge, bill.due_date],
    db,
  );
  if (!row) throw new Error("Bill insert returned no row");
  return row.id;
}

export async function linkEntries(billId: number, entryIds: readonly number[], db: Queryable): Promise<number> {
  const result = await db.query("UPDATE daily_entries SET bill_id = $1 WHERE id = ANY($2::int[]) AND bill_id IS NULL", [billId, entryIds]);
  return result.rowCount ?? 0;
}

/** The customer's advances (no bill, not reversed), oldest first, locked. */
export function openAdvances(customerId: number, db: Queryable) {
  return query<{ id: number; amount: string }>(
    `SELECT p.id, p.amount FROM payments p
     WHERE p.customer_id = $1 AND p.bill_id IS NULL
       AND NOT EXISTS (SELECT 1 FROM payment_reversals r WHERE r.payment_id = p.id)
     ORDER BY p.paid_on, p.id FOR UPDATE`,
    [customerId],
    db,
  );
}

export async function applyAdvances(billId: number, paymentIds: readonly number[], db: Queryable): Promise<void> {
  if (paymentIds.length === 0) return;
  await db.query("UPDATE payments SET bill_id = $1, auto_applied = true WHERE id = ANY($2::int[])", [billId, paymentIds]);
}

/** On cancel: auto-applied advances become advances again; entries become unbilled again. */
export async function releaseBill(billId: number, db: Queryable): Promise<void> {
  await db.query("UPDATE payments SET bill_id = NULL, auto_applied = false WHERE bill_id = $1 AND auto_applied", [billId]);
  await db.query("UPDATE daily_entries SET bill_id = NULL WHERE bill_id = $1", [billId]);
}
