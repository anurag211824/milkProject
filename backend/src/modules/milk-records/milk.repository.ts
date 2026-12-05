import type { MilkRecord, MilkRecordsQuery, Session } from "@milk/shared";
import { query, queryOne, type Queryable } from "../../db/query.js";
import { iso } from "../../kernel/mapping.js";
import { litres } from "../../kernel/money.js";
import { pageOffset, SqlFilter } from "../../kernel/pagination.js";

export interface MilkRow {
  id: number;
  cow_id: number;
  cow_name: string;
  record_date: string;
  session: Session;
  quantity_liters: string;
  no_milk_reason: string | null;
  recorded_by: number | null;
  recorded_by_name: string | null;
  recorded_at: Date;
}

export const MILK_SELECT = `SELECT m.id, m.cow_id, c.name AS cow_name, m.record_date, m.session, m.quantity_liters,
    m.no_milk_reason, m.recorded_by, e.name AS recorded_by_name, m.recorded_at
  FROM daily_milk_records m JOIN cows c ON c.id = m.cow_id LEFT JOIN employees e ON e.id = m.recorded_by`;

export function toMilkRecord(row: MilkRow): MilkRecord {
  return { ...row, quantity_liters: litres(row.quantity_liters), recorded_at: iso(row.recorded_at) };
}

export async function listMilk(q: MilkRecordsQuery, extra: { ownerId?: number | undefined; noMilk?: boolean | undefined } = {}) {
  const filter = new SqlFilter();
  if (q.cow_id) filter.add("m.cow_id = ?", q.cow_id);
  if (q.record_date) filter.add("m.record_date = ?::date", q.record_date);
  if (q.startDate) filter.add("m.record_date >= ?::date", q.startDate);
  if (q.endDate) filter.add("m.record_date <= ?::date", q.endDate);
  if (q.session) filter.add("m.session = ?", q.session);
  if (q.recorded_by) filter.add("m.recorded_by = ?", q.recorded_by);
  if (extra.ownerId) filter.add("m.recorded_by = ?", extra.ownerId);
  if (extra.noMilk) filter.raw("m.quantity_liters = 0");
  const where = filter.where();
  const count = await queryOne<{ total: number }>(`SELECT count(*)::int AS total FROM daily_milk_records m ${where}`, filter.params);
  const limit = filter.param(q.limit);
  const offset = filter.param(pageOffset(q));
  const direction = q.order === "asc" ? "ASC" : "DESC";
  const rows = await query<MilkRow>(
    `${MILK_SELECT} ${where} ORDER BY m.record_date ${direction}, m.session ${direction}, c.name, m.id LIMIT ${limit} OFFSET ${offset}`,
    filter.params,
  );
  return { rows, total: count?.total ?? 0 };
}

export function findMilk(id: number, db?: Queryable): Promise<MilkRow | undefined> {
  return queryOne<MilkRow>(`${MILK_SELECT} WHERE m.id = $1`, [id], db);
}

export async function recordExists(cowId: number, date: string, session: Session, db: Queryable): Promise<boolean> {
  return (await queryOne("SELECT id FROM daily_milk_records WHERE cow_id = $1 AND record_date = $2 AND session = $3", [cowId, date, session], db)) !== undefined;
}

export async function insertMilk(
  values: { cow_id: number; record_date: string; session: Session; quantity_liters: number; no_milk_reason: string | null; recorded_by: number },
  db: Queryable,
): Promise<number> {
  const row = await queryOne<{ id: number }>(
    `INSERT INTO daily_milk_records (cow_id, record_date, session, quantity_liters, no_milk_reason, recorded_by)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [values.cow_id, values.record_date, values.session, values.quantity_liters.toFixed(3), values.no_milk_reason, values.recorded_by],
    db,
  );
  if (!row) throw new Error("Milk record insert returned no row");
  return row.id;
}

export async function updateMilk(id: number, quantity: string, reason: string | null, db: Queryable): Promise<void> {
  await query("UPDATE daily_milk_records SET quantity_liters = $2, no_milk_reason = $3 WHERE id = $1", [id, quantity, reason], db);
}

export async function deleteMilk(id: number, db: Queryable): Promise<void> {
  await query("DELETE FROM daily_milk_records WHERE id = $1", [id], db);
}
