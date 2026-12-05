import type { Cow, CowStatus, CowsQuery, HealthStatus } from "@milk/shared";
import { query, queryOne, type Queryable } from "../../db/query.js";
import { litres, money } from "../../kernel/money.js";
import { orderBy, pageOffset, SqlFilter } from "../../kernel/pagination.js";
import { likePattern } from "../../kernel/sql.js";

export interface CowRow {
  id: number;
  name: string;
  breed: string;
  date_of_birth: string;
  purchase_date: string;
  purchase_price: string;
  status: CowStatus;
  avg_daily_litres: string;
  last_milk_date: string | null;
  health_status: HealthStatus | null;
  next_checkup: string | null;
}

/** Cow plus its recent average, last milking day and latest health check. todayParam is a "$n" placeholder. */
function cowSelect(todayParam: string): string {
  return `SELECT c.id, c.name, c.breed, c.date_of_birth, c.purchase_date, c.purchase_price, c.status,
      COALESCE((SELECT sum(m.quantity_liters) / NULLIF(count(DISTINCT m.record_date), 0) FROM daily_milk_records m
                WHERE m.cow_id = c.id AND m.record_date > ${todayParam}::date - 30), 0) AS avg_daily_litres,
      (SELECT max(m.record_date) FROM daily_milk_records m WHERE m.cow_id = c.id AND m.quantity_liters > 0) AS last_milk_date,
      h.health_status, h.next_checkup
    FROM cows c
    LEFT JOIN LATERAL (SELECT hr.health_status, hr.next_checkup FROM cow_health_records hr
                       WHERE hr.cow_id = c.id ORDER BY hr.checked_on DESC, hr.id DESC LIMIT 1) h ON true`;
}

export function toCow(row: CowRow): Cow {
  return { ...row, purchase_price: money(row.purchase_price), avg_daily_litres: litres(row.avg_daily_litres) };
}

const SORT = { name: "c.name", purchase_date: "c.purchase_date", id: "c.id" } as const;

export async function listCows(q: CowsQuery, today: string): Promise<{ rows: CowRow[]; total: number }> {
  const filter = new SqlFilter();
  if (q.status) filter.add("c.status = ?", q.status);
  if (q.group === "herd") filter.raw("c.status IN ('active', 'dry')");
  if (q.breed) filter.add("c.breed ILIKE ?", likePattern(q.breed));
  if (q.search) filter.add("(c.name ILIKE ? OR c.breed ILIKE ?)", likePattern(q.search));
  const where = filter.where();
  const count = await queryOne<{ total: number }>(`SELECT count(*)::int AS total FROM cows c ${where}`, filter.params);
  const todayParam = filter.param(today);
  const limit = filter.param(q.limit);
  const offset = filter.param(pageOffset(q));
  const rows = await query<CowRow>(
    `${cowSelect(todayParam)} ${where} ${orderBy(SORT, q.sortBy, q.order, "c.id")} LIMIT ${limit} OFFSET ${offset}`,
    filter.params,
  );
  return { rows, total: count?.total ?? 0 };
}

export function findCow(id: number, today: string, db?: Queryable): Promise<CowRow | undefined> {
  return queryOne<CowRow>(`${cowSelect("$2")} WHERE c.id = $1`, [id, today], db);
}

export function lockCow(id: number, db: Queryable): Promise<{ id: number; name: string; status: CowStatus } | undefined> {
  return queryOne("SELECT id, name, status FROM cows WHERE id = $1 FOR UPDATE", [id], db);
}

export interface CowValues {
  name: string;
  breed: string;
  date_of_birth: string;
  purchase_date: string;
  purchase_price: number;
}

export async function insertCow(values: CowValues & { status: CowStatus }, db: Queryable): Promise<number> {
  const row = await queryOne<{ id: number }>(
    `INSERT INTO cows (name, breed, date_of_birth, purchase_date, purchase_price, status) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [values.name, values.breed, values.date_of_birth, values.purchase_date, values.purchase_price.toFixed(2), values.status],
    db,
  );
  if (!row) throw new Error("Cow insert returned no row");
  return row.id;
}

export async function updateCow(id: number, values: CowValues, db: Queryable): Promise<void> {
  await query(
    "UPDATE cows SET name = $2, breed = $3, date_of_birth = $4, purchase_date = $5, purchase_price = $6 WHERE id = $1",
    [id, values.name, values.breed, values.date_of_birth, values.purchase_date, values.purchase_price.toFixed(2)],
    db,
  );
}

export async function setCowStatus(id: number, status: CowStatus, db: Queryable): Promise<void> {
  await query("UPDATE cows SET status = $2 WHERE id = $1", [id, status], db);
}

/** Cows still on the farm (active or dry) that can get new milk or feed records. */
export async function cowAcceptsRecords(cowId: number, db?: Queryable): Promise<{ name: string; status: CowStatus } | undefined> {
  return queryOne<{ name: string; status: CowStatus }>("SELECT name, status FROM cows WHERE id = $1", [cowId], db);
}
