import type {
  AuthUser, CreateFeedRecordInput, FeedCostSummary, FeedDailySummary, FeedQuery, FeedRecord, Pagination, UpdateFeedRecordInput,
} from "@milk/shared";
import { query, queryOne, type Queryable } from "../../db/query.js";
import { withTransaction } from "../../db/transaction.js";
import { ApiError } from "../../kernel/ApiError.js";
import { addDays, startOfMonth, todayInBusinessTz } from "../../kernel/dates.js";
import { dec, money, moneyOrNull } from "../../kernel/money.js";
import { buildPagination, pageOffset, SqlFilter } from "../../kernel/pagination.js";
import { likePattern } from "../../kernel/sql.js";
import { writeAudit, type AuditContext } from "../audit-logs/audit.repository.js";
import { assertCowOnFarm } from "../cows/cows.service.js";

interface FeedRow {
  id: number;
  cow_id: number | null;
  cow_name: string | null;
  feed_date: string;
  feed_type: string;
  quantity_kg: string;
  cost: string | null;
  recorded_by: number | null;
  recorded_by_name: string | null;
}

const SELECT = `SELECT f.id, f.cow_id, c.name AS cow_name, f.feed_date, f.feed_type, f.quantity_kg, f.cost, f.recorded_by,
    e.name AS recorded_by_name
  FROM cow_feed_records f LEFT JOIN cows c ON c.id = f.cow_id LEFT JOIN employees e ON e.id = f.recorded_by`;

const toRecord = (row: FeedRow): FeedRecord => ({ ...row, quantity_kg: money(row.quantity_kg), cost: moneyOrNull(row.cost) });

export async function list(q: FeedQuery): Promise<{ rows: FeedRecord[]; pagination: Pagination }> {
  const filter = new SqlFilter();
  if (q.cow_id) filter.add("f.cow_id = ?", q.cow_id);
  if (q.herd === true) filter.raw("f.cow_id IS NULL");
  if (q.feed_date) filter.add("f.feed_date = ?::date", q.feed_date);
  if (q.startDate) filter.add("f.feed_date >= ?::date", q.startDate);
  if (q.endDate) filter.add("f.feed_date <= ?::date", q.endDate);
  if (q.feed_type) filter.add("f.feed_type ILIKE ?", likePattern(q.feed_type));
  if (q.recorded_by) filter.add("f.recorded_by = ?", q.recorded_by);
  const where = filter.where();
  const count = await queryOne<{ total: number }>(`SELECT count(*)::int AS total FROM cow_feed_records f ${where}`, filter.params);
  const limit = filter.param(q.limit);
  const offset = filter.param(pageOffset(q));
  const direction = q.order === "asc" ? "ASC" : "DESC";
  const rows = await query<FeedRow>(`${SELECT} ${where} ORDER BY f.feed_date ${direction}, f.id ${direction} LIMIT ${limit} OFFSET ${offset}`, filter.params);
  return { rows: rows.map(toRecord), pagination: buildPagination(q, count?.total ?? 0) };
}

export async function get(id: number, db?: Queryable): Promise<FeedRecord> {
  const row = await queryOne<FeedRow>(`${SELECT} WHERE f.id = $1`, [id], db);
  if (!row) throw ApiError.notFound("Feed record not found");
  return toRecord(row);
}

function checkDate(date: string): void {
  if (date > todayInBusinessTz()) throw ApiError.unprocessable("The feed date is in the future", [{ path: "feed_date", message: "Pick today or earlier" }]);
}

export async function create(input: CreateFeedRecordInput, user: AuthUser, audit: AuditContext): Promise<FeedRecord> {
  checkDate(input.feed_date);
  return withTransaction(async (client) => {
    if (input.cow_id !== undefined) await assertCowOnFarm(input.cow_id, client);
    const row = await queryOne<{ id: number }>(
      `INSERT INTO cow_feed_records (cow_id, feed_date, feed_type, quantity_kg, cost, recorded_by) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [input.cow_id ?? null, input.feed_date, input.feed_type, input.quantity_kg.toFixed(2), input.cost === undefined ? null : input.cost.toFixed(2), user.id],
      client,
    );
    if (!row) throw new Error("Feed insert returned no row");
    const record = await get(row.id, client);
    await writeAudit(audit, { action: "feed.create", entity: "cow_feed_records", entityId: row.id, after: record }, client);
    return record;
  });
}

export async function update(id: number, input: UpdateFeedRecordInput, audit: AuditContext): Promise<FeedRecord> {
  return withTransaction(async (client) => {
    await client.query("SELECT id FROM cow_feed_records WHERE id = $1 FOR UPDATE", [id]);
    const before = await get(id, client);
    const cowId = input.cow_id === undefined ? before.cow_id : input.cow_id;
    if (cowId !== null && cowId !== before.cow_id) await assertCowOnFarm(cowId, client);
    const date = input.feed_date ?? before.feed_date;
    checkDate(date);
    const cost = input.cost === undefined ? before.cost : input.cost;
    await client.query(
      "UPDATE cow_feed_records SET cow_id = $2, feed_date = $3, feed_type = $4, quantity_kg = $5, cost = $6 WHERE id = $1",
      [id, cowId, date, input.feed_type ?? before.feed_type, (input.quantity_kg ?? before.quantity_kg).toFixed(2), cost === null ? null : cost.toFixed(2)],
    );
    const after = await get(id, client);
    await writeAudit(audit, { action: "feed.update", entity: "cow_feed_records", entityId: id, before, after }, client);
    return after;
  });
}

export async function remove(id: number, audit: AuditContext): Promise<void> {
  await withTransaction(async (client) => {
    await client.query("SELECT id FROM cow_feed_records WHERE id = $1 FOR UPDATE", [id]);
    const before = await get(id, client);
    await client.query("DELETE FROM cow_feed_records WHERE id = $1", [id]);
    await writeAudit(audit, { action: "feed.delete", entity: "cow_feed_records", entityId: id, before }, client);
  });
}

/** Feed per day (default the last 30 days). */
export async function dailySummary(startDate?: string, endDate?: string): Promise<FeedDailySummary> {
  const end = endDate ?? todayInBusinessTz();
  const start = startDate ?? addDays(end, -29);
  const rows = await query<{ day: string; kg: string; cost: string; records: number }>(
    `SELECT feed_date::text AS day, sum(quantity_kg) AS kg, COALESCE(sum(cost), 0) AS cost, count(*)::int AS records
     FROM cow_feed_records WHERE feed_date BETWEEN $1 AND $2 GROUP BY feed_date ORDER BY feed_date`,
    [start, end],
  );
  return { start_date: start, end_date: end, days: rows.map((r) => ({ date: r.day, quantity_kg: money(r.kg), cost: money(r.cost), records: r.records })) };
}

/** Feed cost by type and by cow (default this month). */
export async function costSummary(startDate?: string, endDate?: string): Promise<FeedCostSummary> {
  const today = todayInBusinessTz();
  const start = startDate ?? startOfMonth(today);
  const end = endDate ?? today;
  const byType = await query<{ feed_type: string; kg: string; cost: string }>(
    `SELECT feed_type, sum(quantity_kg) AS kg, COALESCE(sum(cost), 0) AS cost FROM cow_feed_records
     WHERE feed_date BETWEEN $1 AND $2 GROUP BY feed_type ORDER BY sum(cost) DESC NULLS LAST, feed_type`,
    [start, end],
  );
  const byCow = await query<{ cow_id: number | null; cow_name: string | null; kg: string; cost: string }>(
    `SELECT f.cow_id, c.name AS cow_name, sum(f.quantity_kg) AS kg, COALESCE(sum(f.cost), 0) AS cost
     FROM cow_feed_records f LEFT JOIN cows c ON c.id = f.cow_id
     WHERE f.feed_date BETWEEN $1 AND $2 GROUP BY f.cow_id, c.name ORDER BY sum(f.cost) DESC NULLS LAST`,
    [start, end],
  );
  return {
    start_date: start,
    end_date: end,
    basis: "Costs written on feed records, for information. The money spent is recorded in Expenses, which profit and loss uses.",
    total_cost: money(byType.reduce((t, r) => t.plus(r.cost), dec(0))),
    total_kg: money(byType.reduce((t, r) => t.plus(r.kg), dec(0))),
    by_type: byType.map((r) => ({ feed_type: r.feed_type, quantity_kg: money(r.kg), cost: money(r.cost) })),
    by_cow: byCow.map((r) => ({ cow_id: r.cow_id, cow_name: r.cow_name ?? "Whole herd", quantity_kg: money(r.kg), cost: money(r.cost) })),
  };
}
