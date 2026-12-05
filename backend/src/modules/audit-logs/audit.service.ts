import type { AuditFilters, AuditLog, AuditLogsQuery, Pagination } from "@milk/shared";
import { env } from "../../config/env.js";
import { query, queryOne } from "../../db/query.js";
import { ApiError } from "../../kernel/ApiError.js";
import { buildPagination, pageOffset, SqlFilter } from "../../kernel/pagination.js";

interface Row {
  id: number;
  actor_id: number | null;
  actor_name: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  before_data: unknown;
  after_data: unknown;
  request_id: string | null;
  created_at: Date;
}

const SELECT = `SELECT a.id, a.actor_id, e.name AS actor_name, a.action, a.entity, a.entity_id, a.before_data, a.after_data, a.request_id, a.created_at
  FROM audit_logs a LEFT JOIN employees e ON e.id = a.actor_id`;

const toLog = (row: Row): AuditLog => ({
  id: row.id,
  actor_id: row.actor_id,
  actor_name: row.actor_name,
  action: row.action,
  entity: row.entity,
  entity_id: row.entity_id,
  before: row.before_data,
  after: row.after_data,
  request_id: row.request_id,
  created_at: row.created_at.toISOString(),
});

/** Who changed what and when, newest first. Dates are business-time calendar days. */
export async function list(q: AuditLogsQuery): Promise<{ rows: AuditLog[]; pagination: Pagination }> {
  if (q.startDate && q.endDate && q.startDate > q.endDate) {
    throw ApiError.unprocessable("The start date must be before the end date", [{ path: "startDate", message: "Pick an earlier date" }]);
  }
  const filter = new SqlFilter();
  if (q.entity) filter.add("a.entity = ?", q.entity);
  if (q.entity_id) filter.add("a.entity_id = ?", q.entity_id);
  if (q.actor_id) filter.add("a.actor_id = ?", q.actor_id);
  if (q.action) filter.add("a.action = ?", q.action);
  if (q.startDate || q.endDate) {
    const tz = filter.param(env.BUSINESS_TZ);
    if (q.startDate) filter.add(`(a.created_at AT TIME ZONE ${tz}::text)::date >= ?::date`, q.startDate);
    if (q.endDate) filter.add(`(a.created_at AT TIME ZONE ${tz}::text)::date <= ?::date`, q.endDate);
  }
  const where = filter.where();
  const count = await queryOne<{ total: number }>(`SELECT count(*)::int AS total FROM audit_logs a ${where}`, filter.params);
  const limit = filter.param(q.limit);
  const offset = filter.param(pageOffset(q));
  const direction = q.order === "asc" ? "ASC" : "DESC";
  const rows = await query<Row>(`${SELECT} ${where} ORDER BY a.created_at ${direction}, a.id ${direction} LIMIT ${limit} OFFSET ${offset}`, filter.params);
  return { rows: rows.map(toLog), pagination: buildPagination(q, count?.total ?? 0) };
}

export async function get(id: number): Promise<AuditLog> {
  const row = await queryOne<Row>(`${SELECT} WHERE a.id = $1`, [id]);
  if (!row) throw ApiError.notFound("Activity not found");
  return toLog(row);
}

/** Choices for the activity log filters: what was changed, which actions happened and who made changes. */
export async function filters(): Promise<AuditFilters> {
  const entities = await query<{ entity: string; count: number }>("SELECT entity, count(*)::int AS count FROM audit_logs GROUP BY entity ORDER BY entity");
  const actions = await query<{ action: string; count: number }>("SELECT action, count(*)::int AS count FROM audit_logs GROUP BY action ORDER BY action");
  const actors = await query<{ id: number; name: string }>(
    "SELECT DISTINCT e.id, e.name FROM audit_logs a JOIN employees e ON e.id = a.actor_id ORDER BY e.name",
  );
  return { entities, actions, actors };
}
