import type { Entry, EntriesQuery, EntryStatus, FulfillmentMode, Session } from "@milk/shared";
import { query, queryOne, type Queryable } from "../../db/query.js";
import { isoOrNull } from "../../kernel/mapping.js";
import { litres, money } from "../../kernel/money.js";
import { orderBy, pageOffset, SqlFilter } from "../../kernel/pagination.js";
import type { EntryValues } from "./entryRules.js";

export interface EntryRow {
  id: number;
  customer_id: number;
  customer_name: string;
  address: string;
  whatsapp_no: string;
  entry_date: string;
  session: Session;
  milk_quantity: string;
  status: EntryStatus;
  fulfillment_mode: FulfillmentMode;
  rate_at_time: string;
  amount: string;
  delivered_by: number | null;
  delivered_by_name: string | null;
  delivered_at: Date | null;
  pickup_confirmed_at: Date | null;
  pickup_confirmed_by: number | null;
  bill_id: number | null;
}

export const ENTRY_SELECT = `SELECT e.id, e.customer_id, c.name AS customer_name, c.address, c.whatsapp_no, e.entry_date,
    e.session, e.milk_quantity, e.status, e.fulfillment_mode, e.rate_at_time, e.amount, e.delivered_by,
    d.name AS delivered_by_name, e.delivered_at, e.pickup_confirmed_at, e.pickup_confirmed_by, e.bill_id
  FROM daily_entries e JOIN customers c ON c.id = e.customer_id LEFT JOIN employees d ON d.id = e.delivered_by`;

export function toEntry(row: EntryRow): Entry {
  return {
    id: row.id,
    customer_id: row.customer_id,
    customer_name: row.customer_name,
    entry_date: row.entry_date,
    session: row.session,
    milk_quantity: litres(row.milk_quantity),
    status: row.status,
    fulfillment_mode: row.fulfillment_mode,
    rate_at_time: money(row.rate_at_time),
    amount: money(row.amount),
    delivered_by: row.delivered_by,
    delivered_by_name: row.delivered_by_name,
    delivered_at: isoOrNull(row.delivered_at),
    pickup_confirmed_at: isoOrNull(row.pickup_confirmed_at),
    pickup_confirmed_by: row.pickup_confirmed_by,
    bill_id: row.bill_id,
  };
}

const SORT = { entry_date: "e.entry_date", customer: "c.name", amount: "e.amount" } as const;

export function entryFilter(q: Partial<EntriesQuery>): SqlFilter {
  const filter = new SqlFilter();
  if (q.date) filter.add("e.entry_date = ?::date", q.date);
  if (q.startDate) filter.add("e.entry_date >= ?::date", q.startDate);
  if (q.endDate) filter.add("e.entry_date <= ?::date", q.endDate);
  if (q.session) filter.add("e.session = ?", q.session);
  if (q.customer_id) filter.add("e.customer_id = ?", q.customer_id);
  if (q.status) filter.add("e.status = ?", q.status);
  if (q.fulfillment_mode) filter.add("e.fulfillment_mode = ?", q.fulfillment_mode);
  if (q.bill_id) filter.add("e.bill_id = ?", q.bill_id);
  if (q.billed === true) filter.raw("e.bill_id IS NOT NULL");
  if (q.billed === false) filter.raw("e.bill_id IS NULL");
  return filter;
}

export async function listEntries(q: EntriesQuery, filter: SqlFilter = entryFilter(q)): Promise<{ rows: EntryRow[]; total: number }> {
  const where = filter.where();
  const count = await queryOne<{ total: number }>(
    `SELECT count(*)::int AS total FROM daily_entries e JOIN customers c ON c.id = e.customer_id ${where}`,
    filter.params,
  );
  const limit = filter.param(q.limit);
  const offset = filter.param(pageOffset(q));
  const sessionOrder = q.order === "desc" ? "e.session DESC" : "e.session ASC";
  const rows = await query<EntryRow>(
    `${ENTRY_SELECT} ${where} ${orderBy(SORT, q.sortBy, q.order, `${sessionOrder}, e.id`)} LIMIT ${limit} OFFSET ${offset}`,
    filter.params,
  );
  return { rows, total: count?.total ?? 0 };
}

export function findEntry(id: number, db?: Queryable): Promise<EntryRow | undefined> {
  return queryOne<EntryRow>(`${ENTRY_SELECT} WHERE e.id = $1`, [id], db);
}

export function lockEntry(id: number, db: Queryable): Promise<{ id: number; bill_id: number | null } | undefined> {
  return queryOne("SELECT id, bill_id FROM daily_entries WHERE id = $1 FOR UPDATE", [id], db);
}

export async function entryExists(customerId: number, date: string, session: Session, db: Queryable): Promise<boolean> {
  const row = await queryOne<{ id: number }>(
    "SELECT id FROM daily_entries WHERE customer_id = $1 AND entry_date = $2 AND session = $3",
    [customerId, date, session],
    db,
  );
  return row !== undefined;
}

export async function insertEntry(
  key: { customer_id: number; entry_date: string; session: Session },
  values: EntryValues,
  db: Queryable,
): Promise<number> {
  const row = await queryOne<{ id: number }>(
    `INSERT INTO daily_entries (customer_id, entry_date, session, milk_quantity, status, fulfillment_mode, rate_at_time, amount)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
    [key.customer_id, key.entry_date, key.session, values.milk_quantity, values.status, values.fulfillment_mode, values.rate_at_time, values.amount],
    db,
  );
  if (!row) throw new Error("Entry insert returned no row");
  return row.id;
}

/** Writes new values; clears delivery/pickup marks that no longer apply (absent, or a changed mode). */
export async function updateEntryValues(id: number, values: EntryValues, db: Queryable): Promise<void> {
  await query(
    `UPDATE daily_entries SET milk_quantity = $2, status = $3::text, fulfillment_mode = $4::text, rate_at_time = $5, amount = $6,
       delivered_by = CASE WHEN $3::text = 'present' AND $4::text = 'home_delivery' THEN delivered_by END,
       delivered_at = CASE WHEN $3::text = 'present' AND $4::text = 'home_delivery' THEN delivered_at END,
       pickup_confirmed_by = CASE WHEN $3::text = 'present' AND $4::text = 'pickup' THEN pickup_confirmed_by END,
       pickup_confirmed_at = CASE WHEN $3::text = 'present' AND $4::text = 'pickup' THEN pickup_confirmed_at END
     WHERE id = $1`,
    [id, values.milk_quantity, values.status, values.fulfillment_mode, values.rate_at_time, values.amount],
    db,
  );
}

export async function deleteEntry(id: number, db: Queryable): Promise<void> {
  await query("DELETE FROM daily_entries WHERE id = $1", [id], db);
}
