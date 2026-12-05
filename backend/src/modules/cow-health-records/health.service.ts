import type { AuthUser, CreateHealthRecordInput, HealthQuery, HealthRecord, HealthStatus, Pagination, UpdateHealthRecordInput } from "@milk/shared";
import { query, queryOne, type Queryable } from "../../db/query.js";
import { withTransaction } from "../../db/transaction.js";
import { ApiError } from "../../kernel/ApiError.js";
import { addDays, todayInBusinessTz } from "../../kernel/dates.js";
import { moneyOrNull } from "../../kernel/money.js";
import { buildPagination, pageOffset, SqlFilter } from "../../kernel/pagination.js";
import { writeAudit, type AuditContext } from "../audit-logs/audit.repository.js";

interface HealthRow {
  id: number;
  cow_id: number;
  cow_name: string;
  checked_on: string;
  health_status: HealthStatus;
  problem: string | null;
  treatment: string | null;
  vet_id: number | null;
  vet_name: string | null;
  cost: string | null;
  next_checkup: string | null;
  checkup_overdue: boolean;
}

/** todayParam: "$n" holding today. A checkup is overdue when its date passed and no newer check exists. */
function healthSelect(todayParam: string): string {
  return `SELECT h.id, h.cow_id, c.name AS cow_name, h.checked_on, h.health_status, h.problem, h.treatment, h.vet_id,
      v.name AS vet_name, h.cost, h.next_checkup,
      (h.next_checkup IS NOT NULL AND h.next_checkup < ${todayParam}::date AND NOT EXISTS (
        SELECT 1 FROM cow_health_records n WHERE n.cow_id = h.cow_id
          AND (n.checked_on > h.checked_on OR (n.checked_on = h.checked_on AND n.id > h.id)))) AS checkup_overdue
    FROM cow_health_records h JOIN cows c ON c.id = h.cow_id LEFT JOIN employees v ON v.id = h.vet_id`;
}

const toRecord = (row: HealthRow): HealthRecord => ({ ...row, cost: moneyOrNull(row.cost) });

/** Latest record per cow still on the farm. */
const LATEST_PER_COW = `h.id IN (SELECT DISTINCT ON (cow_id) id FROM cow_health_records ORDER BY cow_id, checked_on DESC, id DESC)
  AND c.status IN ('active', 'dry')`;

export async function list(q: HealthQuery): Promise<{ rows: HealthRecord[]; pagination: Pagination }> {
  const filter = new SqlFilter();
  if (q.cow_id) filter.add("h.cow_id = ?", q.cow_id);
  if (q.vet_id) filter.add("h.vet_id = ?", q.vet_id);
  if (q.health_status) filter.add("h.health_status = ?", q.health_status);
  if (q.checked_on) filter.add("h.checked_on = ?::date", q.checked_on);
  if (q.next_checkup) filter.add("h.next_checkup = ?::date", q.next_checkup);
  if (q.startDate) filter.add("h.checked_on >= ?::date", q.startDate);
  if (q.endDate) filter.add("h.checked_on <= ?::date", q.endDate);
  const where = filter.where();
  const count = await queryOne<{ total: number }>(`SELECT count(*)::int AS total FROM cow_health_records h ${where}`, filter.params);
  const today = filter.param(todayInBusinessTz());
  const limit = filter.param(q.limit);
  const offset = filter.param(pageOffset(q));
  const direction = q.order === "asc" ? "ASC" : "DESC";
  const rows = await query<HealthRow>(`${healthSelect(today)} ${where} ORDER BY h.checked_on ${direction}, h.id ${direction} LIMIT ${limit} OFFSET ${offset}`, filter.params);
  return { rows: rows.map(toRecord), pagination: buildPagination(q, count?.total ?? 0) };
}

export async function get(id: number, db?: Queryable): Promise<HealthRecord> {
  const row = await queryOne<HealthRow>(`${healthSelect("$2")} WHERE h.id = $1`, [id, todayInBusinessTz()], db);
  if (!row) throw ApiError.notFound("Health record not found");
  return toRecord(row);
}

/** Checkups due by endDate (default two weeks ahead), including overdue ones, for cows on the farm. */
export async function upcoming(startDate?: string, endDate?: string): Promise<HealthRecord[]> {
  const today = todayInBusinessTz();
  const end = endDate ?? addDays(startDate ?? today, 14);
  const rows = await query<HealthRow>(
    `${healthSelect("$1")} WHERE ${LATEST_PER_COW} AND h.next_checkup IS NOT NULL AND h.next_checkup <= $2 ORDER BY h.next_checkup, c.name`,
    [today, end],
  );
  return rows.map(toRecord);
}

/** Cows whose latest check says sick or under treatment. */
export async function sickCows(): Promise<HealthRecord[]> {
  const rows = await query<HealthRow>(
    `${healthSelect("$1")} WHERE ${LATEST_PER_COW} AND h.health_status IN ('sick', 'under_treatment') ORDER BY h.checked_on DESC`,
    [todayInBusinessTz()],
  );
  return rows.map(toRecord);
}

/** The vet must be an employee with the vet role. A vet recording a check is the vet by default. */
async function chooseVet(requested: number | null | undefined, user: AuthUser, db: Queryable): Promise<number | null> {
  const id = requested === undefined ? (user.role === "vet" ? user.id : null) : requested;
  if (id === null) return null;
  const vet = await queryOne<{ id: number }>("SELECT id FROM employees WHERE id = $1 AND role = 'vet'", [id], db);
  if (!vet) throw ApiError.unprocessable("Choose a vet", [{ path: "vet_id", message: "This employee is not a vet" }]);
  return id;
}

function checkDates(checkedOn: string, nextCheckup: string | null): void {
  if (checkedOn > todayInBusinessTz()) throw ApiError.unprocessable("The check date is in the future", [{ path: "checked_on", message: "Pick today or earlier" }]);
  if (nextCheckup && nextCheckup < checkedOn) throw ApiError.unprocessable("The next checkup must be after this one", [{ path: "next_checkup", message: "Pick a later date" }]);
}

export async function create(input: CreateHealthRecordInput, user: AuthUser, audit: AuditContext): Promise<HealthRecord> {
  checkDates(input.checked_on, input.next_checkup ?? null);
  return withTransaction(async (client) => {
    const cow = await queryOne<{ id: number }>("SELECT id FROM cows WHERE id = $1", [input.cow_id], client);
    if (!cow) throw ApiError.unprocessable("Cow not found", [{ path: "cow_id", message: "Choose an existing cow" }]);
    const vetId = await chooseVet(input.vet_id, user, client);
    const row = await queryOne<{ id: number }>(
      `INSERT INTO cow_health_records (cow_id, checked_on, health_status, problem, treatment, vet_id, cost, next_checkup)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [input.cow_id, input.checked_on, input.health_status, input.problem || null, input.treatment || null, vetId,
        input.cost === undefined ? null : input.cost.toFixed(2), input.next_checkup ?? null],
      client,
    );
    if (!row) throw new Error("Health record insert returned no row");
    const record = await get(row.id, client);
    await writeAudit(audit, { action: "health.create", entity: "cow_health_records", entityId: row.id, after: record }, client);
    return record;
  });
}

export async function update(id: number, input: UpdateHealthRecordInput, user: AuthUser, audit: AuditContext): Promise<HealthRecord> {
  return withTransaction(async (client) => {
    await client.query("SELECT id FROM cow_health_records WHERE id = $1 FOR UPDATE", [id]);
    const before = await get(id, client);
    const next = {
      checked_on: input.checked_on ?? before.checked_on,
      health_status: input.health_status ?? before.health_status,
      problem: input.problem === undefined ? before.problem : input.problem,
      treatment: input.treatment === undefined ? before.treatment : input.treatment,
      vet_id: input.vet_id === undefined ? before.vet_id : await chooseVet(input.vet_id, user, client),
      cost: input.cost === undefined ? before.cost : input.cost,
      next_checkup: input.next_checkup === undefined ? before.next_checkup : input.next_checkup,
    };
    checkDates(next.checked_on, next.next_checkup);
    await client.query(
      `UPDATE cow_health_records SET checked_on = $2, health_status = $3, problem = $4, treatment = $5, vet_id = $6, cost = $7, next_checkup = $8 WHERE id = $1`,
      [id, next.checked_on, next.health_status, next.problem, next.treatment, next.vet_id, next.cost === null ? null : next.cost.toFixed(2), next.next_checkup],
    );
    const after = await get(id, client);
    await writeAudit(audit, { action: "health.update", entity: "cow_health_records", entityId: id, before, after }, client);
    return after;
  });
}

export async function forVet(employeeId: number, q: HealthQuery): Promise<{ rows: HealthRecord[]; pagination: Pagination }> {
  if (!(await queryOne<{ id: number }>("SELECT id FROM employees WHERE id = $1", [employeeId]))) throw ApiError.notFound("Employee not found");
  return list({ ...q, vet_id: employeeId });
}
