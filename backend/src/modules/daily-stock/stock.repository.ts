import type { Session, Stock, StockQuery } from "@milk/shared";
import { query, queryOne, type Queryable } from "../../db/query.js";
import { dec, litres } from "../../kernel/money.js";
import { pageOffset, SqlFilter } from "../../kernel/pagination.js";

export interface StockRow {
  id: number;
  stock_date: string;
  session: Session;
  milk_produced: string;
  milk_sold: string;
  milk_wasted: string;
  note: string | null;
  recorded_by: number | null;
  recorded_by_name: string | null;
}

export const STOCK_SELECT = `SELECT s.id, s.stock_date, s.session, s.milk_produced, s.milk_sold, s.milk_wasted, s.note, s.recorded_by,
    e.name AS recorded_by_name
  FROM daily_stock s LEFT JOIN employees e ON e.id = s.recorded_by`;

export function toStock(row: StockRow): Stock {
  return {
    ...row,
    milk_produced: litres(row.milk_produced),
    milk_sold: litres(row.milk_sold),
    milk_wasted: litres(row.milk_wasted),
    remaining: litres(dec(row.milk_produced).minus(row.milk_sold).minus(row.milk_wasted)),
  };
}

export async function listStock(q: StockQuery): Promise<{ rows: StockRow[]; total: number }> {
  const filter = new SqlFilter();
  if (q.stock_date) filter.add("s.stock_date = ?::date", q.stock_date);
  if (q.startDate) filter.add("s.stock_date >= ?::date", q.startDate);
  if (q.endDate) filter.add("s.stock_date <= ?::date", q.endDate);
  if (q.session) filter.add("s.session = ?", q.session);
  if (q.recorded_by) filter.add("s.recorded_by = ?", q.recorded_by);
  const where = filter.where();
  const count = await queryOne<{ total: number }>(`SELECT count(*)::int AS total FROM daily_stock s ${where}`, filter.params);
  const limit = filter.param(q.limit);
  const offset = filter.param(pageOffset(q));
  const direction = q.order === "asc" ? "ASC" : "DESC";
  const rows = await query<StockRow>(`${STOCK_SELECT} ${where} ORDER BY s.stock_date ${direction}, s.session ${direction} LIMIT ${limit} OFFSET ${offset}`, filter.params);
  return { rows, total: count?.total ?? 0 };
}

export function findStock(id: number, db?: Queryable): Promise<StockRow | undefined> {
  return queryOne<StockRow>(`${STOCK_SELECT} WHERE s.id = $1`, [id], db);
}

export function stockBetween(start: string, end: string): Promise<StockRow[]> {
  return query<StockRow>(`${STOCK_SELECT} WHERE s.stock_date BETWEEN $1 AND $2 ORDER BY s.stock_date, s.session`, [start, end]);
}

export interface RecordedRow {
  day: string;
  session: Session;
  produced: string;
  sold: string;
}

/**
 * What the source records say per date and session: litres from cows' milk records (produced)
 * and present daily entries (sold to customers).
 */
export function recordedBetween(start: string, end: string, db?: Queryable): Promise<RecordedRow[]> {
  return query<RecordedRow>(
    `WITH produced AS (
       SELECT record_date AS day, session, sum(quantity_liters) AS litres FROM daily_milk_records
       WHERE record_date BETWEEN $1 AND $2 GROUP BY 1, 2),
     sold AS (
       SELECT entry_date AS day, session, sum(milk_quantity) AS litres FROM daily_entries
       WHERE entry_date BETWEEN $1 AND $2 AND status = 'present' GROUP BY 1, 2)
     SELECT COALESCE(p.day, s.day)::text AS day, COALESCE(p.session, s.session) AS session,
       COALESCE(p.litres, 0) AS produced, COALESCE(s.litres, 0) AS sold
     FROM produced p FULL JOIN sold s ON s.day = p.day AND s.session = p.session
     ORDER BY 1, 2`,
    [start, end],
    db,
  );
}
