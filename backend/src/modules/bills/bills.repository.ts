import type { Bill, BillStatus } from "@milk/shared";
import { query, queryOne, type Queryable } from "../../db/query.js";
import { iso } from "../../kernel/mapping.js";
import { dec, litres, money } from "../../kernel/money.js";
import { pageOffset, SqlFilter } from "../../kernel/pagination.js";
import { likePattern } from "../../kernel/sql.js";

export interface BillRow {
  id: number;
  customer_id: number;
  customer_name: string;
  bill_number: string;
  start_date: string;
  end_date: string;
  total_milk: string;
  milk_charge: string;
  delivery_charge: string;
  previous_balance: string;
  total_charge: string;
  amount_paid: string;
  due_date: string;
  bill_status: BillStatus;
  generated_at: Date;
  is_superseded: boolean;
}

/** A bill is superseded once a later non-cancelled bill of the same customer carried its balance forward. */
export const SUPERSEDED_SQL = `(b.bill_status <> 'cancelled' AND EXISTS (SELECT 1 FROM bills nb WHERE nb.customer_id = b.customer_id
       AND nb.bill_status <> 'cancelled' AND nb.start_date > b.end_date))`;

export const BILL_SELECT = `SELECT b.id, b.customer_id, c.name AS customer_name, b.bill_number, b.start_date, b.end_date,
    b.total_milk, b.milk_charge, b.delivery_charge, b.previous_balance, b.total_charge, b.amount_paid, b.due_date,
    b.bill_status, b.generated_at, ${SUPERSEDED_SQL} AS is_superseded
  FROM bills b JOIN customers c ON c.id = b.customer_id`;

/** Open = unpaid or part paid, and not carried into a later bill. */
export const OPEN_SQL = `(b.bill_status IN ('unpaid', 'partial') AND NOT ${SUPERSEDED_SQL})`;

export function toBill(row: BillRow, today: string): Bill {
  const outstanding = dec(row.total_charge).minus(row.amount_paid);
  const open = row.bill_status === "unpaid" || row.bill_status === "partial";
  return {
    id: row.id,
    customer_id: row.customer_id,
    customer_name: row.customer_name,
    bill_number: row.bill_number,
    start_date: row.start_date,
    end_date: row.end_date,
    total_milk: litres(row.total_milk),
    milk_charge: money(row.milk_charge),
    delivery_charge: money(row.delivery_charge),
    previous_balance: money(row.previous_balance),
    total_charge: money(row.total_charge),
    amount_paid: money(row.amount_paid),
    outstanding: row.bill_status === "cancelled" ? 0 : money(outstanding),
    due_date: row.due_date,
    bill_status: row.bill_status,
    is_overdue: open && !row.is_superseded && row.due_date < today,
    is_superseded: row.is_superseded,
    generated_at: iso(row.generated_at),
  };
}

export interface BillListFilter {
  customerId?: number | undefined;
  state?: "open" | "overdue" | BillStatus | undefined;
  search?: string | undefined;
  startDate?: string | undefined;
  endDate?: string | undefined;
  dueBefore?: string | undefined;
  today?: string | undefined;
  order?: "asc" | "desc" | undefined;
  sort?: "period" | "due" | undefined;
  page: number;
  limit: number;
}

/** Bills whose period overlaps the range, newest first (or by due date for collection lists). */
export async function listBills(f: BillListFilter, db?: Queryable): Promise<{ rows: BillRow[]; total: number }> {
  const filter = new SqlFilter();
  if (f.customerId) filter.add("b.customer_id = ?", f.customerId);
  if (f.startDate) filter.add("b.end_date >= ?::date", f.startDate);
  if (f.endDate) filter.add("b.start_date <= ?::date", f.endDate);
  if (f.dueBefore) filter.add("b.due_date < ?::date", f.dueBefore);
  if (f.search) filter.add("(c.name ILIKE ? OR b.bill_number ILIKE ?)", likePattern(f.search));
  if (f.state === "open") filter.raw(OPEN_SQL);
  else if (f.state === "overdue") {
    filter.raw(OPEN_SQL);
    filter.add("b.due_date < ?::date", f.today ?? "1900-01-01");
  } else if (f.state) filter.add("b.bill_status = ?", f.state);
  const where = filter.where();
  const count = await queryOne<{ total: number }>(
    `SELECT count(*)::int AS total FROM bills b JOIN customers c ON c.id = b.customer_id ${where}`,
    filter.params,
    db,
  );
  const limit = filter.param(f.limit);
  const offset = filter.param(pageOffset(f));
  const direction = f.order === "asc" ? "ASC" : "DESC";
  const orderSql = f.sort === "due" ? `b.due_date ${direction}, b.id` : `b.start_date ${direction}, b.id ${direction}`;
  const rows = await query<BillRow>(`${BILL_SELECT} ${where} ORDER BY ${orderSql} LIMIT ${limit} OFFSET ${offset}`, filter.params, db);
  return { rows, total: count?.total ?? 0 };
}

export function findBill(id: number, db?: Queryable): Promise<BillRow | undefined> {
  return queryOne<BillRow>(`${BILL_SELECT} WHERE b.id = $1`, [id], db);
}

export function lockBill(id: number, db: Queryable): Promise<{ id: number; customer_id: number } | undefined> {
  return queryOne("SELECT id, customer_id FROM bills WHERE id = $1 FOR UPDATE", [id], db);
}

/** Recomputes amount_paid from effective (not reversed) payments and the matching status. */
export async function refreshBillPayments(billId: number, db: Queryable): Promise<void> {
  await query(
    `UPDATE bills b SET amount_paid = p.total,
       bill_status = CASE WHEN b.bill_status = 'cancelled' THEN 'cancelled'
                          WHEN p.total >= b.total_charge THEN 'paid'
                          WHEN p.total = 0 THEN 'unpaid' ELSE 'partial' END
     FROM (SELECT COALESCE(sum(amount), 0) AS total FROM effective_payments WHERE bill_id = $1) p
     WHERE b.id = $1`,
    [billId],
    db,
  );
}
