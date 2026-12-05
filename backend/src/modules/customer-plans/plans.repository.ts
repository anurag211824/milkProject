import type { ActivePlansQuery, Plan, PlanModel, PlansQuery } from "@milk/shared";
import { query, queryOne, type Queryable } from "../../db/query.js";
import { money, litres } from "../../kernel/money.js";
import { pageOffset, SqlFilter } from "../../kernel/pagination.js";
import { likePattern } from "../../kernel/sql.js";

export interface PlanRow {
  id: number;
  customer_id: number;
  customer_name: string;
  morning_qty: string;
  evening_qty: string;
  price_agreed: string;
  default_price: string;
  is_home_delivery: boolean;
  delivery_charge_per_day: string;
  model: PlanModel;
  start_date: string;
  end_date: string | null;
  is_active_today: boolean;
  entry_count: number;
}

/** SELECT for plans; todayParam is the "$n" placeholder holding today's date. */
function planSelect(todayParam: string): string {
  return `SELECT p.id, p.customer_id, c.name AS customer_name, p.morning_qty, p.evening_qty, p.price_agreed,
      p.default_price, p.is_home_delivery, p.delivery_charge_per_day, p.model, p.start_date, p.end_date,
      (p.start_date <= ${todayParam}::date AND (p.end_date IS NULL OR p.end_date >= ${todayParam}::date)) AS is_active_today,
      (SELECT count(*)::int FROM daily_entries e WHERE e.customer_id = p.customer_id AND e.entry_date >= p.start_date
         AND (p.end_date IS NULL OR e.entry_date <= p.end_date)) AS entry_count
    FROM customer_plans p JOIN customers c ON c.id = p.customer_id`;
}

export function toPlan(row: PlanRow): Plan {
  return {
    id: row.id,
    customer_id: row.customer_id,
    customer_name: row.customer_name,
    morning_qty: litres(row.morning_qty),
    evening_qty: litres(row.evening_qty),
    price_agreed: money(row.price_agreed),
    default_price: money(row.default_price),
    is_home_delivery: row.is_home_delivery,
    delivery_charge_per_day: money(row.delivery_charge_per_day),
    model: row.model,
    start_date: row.start_date,
    end_date: row.end_date,
    is_active_today: row.is_active_today,
    entry_count: row.entry_count,
  };
}

async function listWith(filter: SqlFilter, today: string, page: { page: number; limit: number }, orderSql: string) {
  const where = filter.where();
  // Count before adding the "today" parameter: Postgres rejects parameters a query never uses.
  const count = await queryOne<{ total: number }>(
    `SELECT count(*)::int AS total FROM customer_plans p JOIN customers c ON c.id = p.customer_id ${where}`,
    filter.params,
  );
  const todayParam = filter.param(today);
  const limit = filter.param(page.limit);
  const offset = filter.param(pageOffset(page));
  const rows = await query<PlanRow>(`${planSelect(todayParam)} ${where} ${orderSql} LIMIT ${limit} OFFSET ${offset}`, filter.params);
  return { rows, total: count?.total ?? 0 };
}

export function listPlans(q: PlansQuery, today: string) {
  const filter = new SqlFilter();
  if (q.customer_id) filter.add("p.customer_id = ?", q.customer_id);
  if (q.model) filter.add("p.model = ?", q.model);
  if (q.activeOn) filter.add("p.start_date <= ?::date AND (p.end_date IS NULL OR p.end_date >= ?::date)", q.activeOn);
  if (q.startDate) filter.add("(p.end_date IS NULL OR p.end_date >= ?::date)", q.startDate);
  if (q.endDate) filter.add("p.start_date <= ?::date", q.endDate);
  const direction = q.order === "asc" ? "ASC" : "DESC";
  return listWith(filter, today, q, `ORDER BY p.start_date ${direction}, p.id ${direction}`);
}

export function listActivePlans(q: ActivePlansQuery, date: string, today: string) {
  const filter = new SqlFilter();
  filter.add("p.start_date <= ?::date AND (p.end_date IS NULL OR p.end_date >= ?::date)", date);
  filter.raw("c.is_active");
  if (q.search) filter.add("(c.name ILIKE ? OR c.whatsapp_no ILIKE ?)", likePattern(q.search));
  return listWith(filter, today, q, `ORDER BY c.name ${q.order === "desc" ? "DESC" : "ASC"}, p.id`);
}

export function findPlanById(id: number, today: string, db?: Queryable): Promise<PlanRow | undefined> {
  return queryOne<PlanRow>(`${planSelect("$2")} WHERE p.id = $1`, [id, today], db);
}

export function lockPlan(id: number, db: Queryable): Promise<{ id: number; customer_id: number } | undefined> {
  return queryOne("SELECT id, customer_id FROM customer_plans WHERE id = $1 FOR UPDATE", [id], db);
}

/** The plan that covers a date for a customer (at most one, enforced by the exclusion constraint). */
export function findPlanOn(customerId: number, date: string, today: string, db?: Queryable): Promise<PlanRow | undefined> {
  return queryOne<PlanRow>(
    `${planSelect("$3")} WHERE p.customer_id = $1 AND p.start_date <= $2::date AND (p.end_date IS NULL OR p.end_date >= $2::date)`,
    [customerId, date, today],
    db,
  );
}

export function findPlansActiveOn(customerIds: readonly number[], date: string, db?: Queryable): Promise<PlanRow[]> {
  if (customerIds.length === 0) return Promise.resolve([]);
  return query<PlanRow>(
    `${planSelect("$2")} WHERE p.customer_id = ANY($1::int[]) AND p.start_date <= $2::date AND (p.end_date IS NULL OR p.end_date >= $2::date)`,
    [customerIds, date],
    db,
  );
}

/** Plans of a customer that are still running on or after a date. */
export function findPlansFrom(customerId: number, date: string, db: Queryable) {
  return query<{ id: number; start_date: string; end_date: string | null }>(
    "SELECT id, start_date, end_date FROM customer_plans WHERE customer_id = $1 AND (end_date IS NULL OR end_date >= $2::date) FOR UPDATE",
    [customerId, date],
    db,
  );
}

export interface PlanValues {
  customer_id: number;
  morning_qty: number;
  evening_qty: number;
  price_agreed: number;
  default_price: number;
  is_home_delivery: boolean;
  delivery_charge_per_day: number;
  model: PlanModel;
  start_date: string;
  end_date: string | null;
}

export async function insertPlan(values: PlanValues, db: Queryable): Promise<number> {
  const row = await queryOne<{ id: number }>(
    `INSERT INTO customer_plans (customer_id, morning_qty, evening_qty, price_agreed, default_price, is_home_delivery,
       delivery_charge_per_day, model, start_date, end_date)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
    [
      values.customer_id, String(values.morning_qty), String(values.evening_qty), String(values.price_agreed),
      String(values.default_price), values.is_home_delivery, String(values.delivery_charge_per_day), values.model,
      values.start_date, values.end_date,
    ],
    db,
  );
  if (!row) throw new Error("Plan insert returned no row");
  return row.id;
}

export async function updatePlanValues(id: number, values: Omit<PlanValues, "customer_id">, db: Queryable): Promise<void> {
  await query(
    `UPDATE customer_plans SET morning_qty = $2, evening_qty = $3, price_agreed = $4, default_price = $5,
       is_home_delivery = $6, delivery_charge_per_day = $7, model = $8, start_date = $9, end_date = $10 WHERE id = $1`,
    [
      id, String(values.morning_qty), String(values.evening_qty), String(values.price_agreed), String(values.default_price),
      values.is_home_delivery, String(values.delivery_charge_per_day), values.model, values.start_date, values.end_date,
    ],
    db,
  );
}

export async function setPlanEnd(id: number, endDate: string, db: Queryable): Promise<void> {
  await query("UPDATE customer_plans SET end_date = $2 WHERE id = $1", [id, endDate], db);
}

/** Entries a customer has after a date (up to an optional last date): they need a plan covering them. */
export async function countEntriesAfter(customerId: number, date: string, until: string | null, db: Queryable): Promise<number> {
  const row = await queryOne<{ count: number }>(
    `SELECT count(*)::int AS count FROM daily_entries
     WHERE customer_id = $1 AND entry_date > $2::date AND ($3::date IS NULL OR entry_date <= $3::date)`,
    [customerId, date, until],
    db,
  );
  return row?.count ?? 0;
}
