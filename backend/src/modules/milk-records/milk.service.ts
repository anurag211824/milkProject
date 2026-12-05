import type {
  AuthUser, BulkMilkRecordsInput, CreateMilkRecordInput, FieldError, MilkRecord, MilkRecordsQuery, MilkSheet, Pagination, Session, UpdateMilkRecordInput,
} from "@milk/shared";
import { isPgError } from "../../db/pgErrors.js";
import { query, type Queryable } from "../../db/query.js";
import { withTransaction } from "../../db/transaction.js";
import { ApiError } from "../../kernel/ApiError.js";
import { todayInBusinessTz } from "../../kernel/dates.js";
import { formatDay } from "../../kernel/format.js";
import { dec, litres } from "../../kernel/money.js";
import { buildPagination } from "../../kernel/pagination.js";
import { hasPermission } from "../../kernel/permissions.js";
import { writeAudit, type AuditContext } from "../audit-logs/audit.repository.js";
import { assertCowOnFarm } from "../cows/cows.service.js";
import { syncStock } from "../daily-stock/stockSync.js";
import * as repo from "./milk.repository.js";

/** Milkers (milk-records:own) see and fix only the records they made. */
const ownOnly = (user: AuthUser) => !hasPermission(user, "milk-records:read");

export async function list(q: MilkRecordsQuery, user: AuthUser, noMilk = false): Promise<{ rows: MilkRecord[]; pagination: Pagination }> {
  const { rows, total } = await repo.listMilk(q, { ownerId: ownOnly(user) ? user.id : undefined, noMilk });
  return { rows: rows.map(repo.toMilkRecord), pagination: buildPagination(q, total) };
}

export async function get(id: number, user: AuthUser, db?: Queryable): Promise<MilkRecord> {
  const row = await repo.findMilk(id, db);
  if (!row || (ownOnly(user) && row.recorded_by !== user.id)) throw ApiError.notFound("Milk record not found");
  return repo.toMilkRecord(row);
}

type Prepared = { ok: true } | { ok: false; status: 409 | 422; error: FieldError };

async function prepare(input: CreateMilkRecordInput, today: string, db: Queryable): Promise<Prepared> {
  if (input.record_date > today) return { ok: false, status: 422, error: { path: "record_date", message: "Milk records cannot be in the future" } };
  let name: string;
  try {
    name = await assertCowOnFarm(input.cow_id, db);
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, status: error.status === 409 ? 409 : 422, error: { path: "cow_id", message: error.message } };
    throw error;
  }
  if (await repo.recordExists(input.cow_id, input.record_date, input.session, db)) {
    return { ok: false, status: 409, error: { path: "session", message: `${name} already has a ${input.session} record on ${formatDay(input.record_date)}` } };
  }
  return { ok: true };
}

const values = (input: CreateMilkRecordInput, user: AuthUser) => ({
  ...input,
  no_milk_reason: input.quantity_liters === 0 ? (input.no_milk_reason ?? null) : null,
  recorded_by: user.id,
});

function duplicate(error: unknown): never {
  if (isPgError(error) && error.code === "23505") throw ApiError.conflict("This cow's milk for that session was just saved by someone else");
  throw error;
}

export async function create(input: CreateMilkRecordInput, user: AuthUser): Promise<MilkRecord> {
  return withTransaction(async (client) => {
    const prepared = await prepare(input, todayInBusinessTz(), client);
    if (!prepared.ok) throw new ApiError(prepared.status, prepared.error.message, [prepared.error]);
    const id = await repo.insertMilk(values(input, user), client).catch(duplicate);
    await syncStock([{ date: input.record_date, session: input.session }], client);
    return get(id, user, client);
  });
}

/** All or nothing: if any row breaks a rule nothing is saved and each bad row is listed by index. */
export async function createBulk(input: BulkMilkRecordsInput, user: AuthUser): Promise<MilkRecord[]> {
  return withTransaction(async (client) => {
    const today = todayInBusinessTz();
    const errors: FieldError[] = [];
    const seen = new Set<string>();
    for (const [index, record] of input.records.entries()) {
      const key = `${record.cow_id}|${record.record_date}|${record.session}`;
      if (seen.has(key)) {
        errors.push({ path: `records.${index}.session`, message: "This cow and session appear twice" });
        continue;
      }
      seen.add(key);
      const prepared = await prepare(record, today, client);
      if (!prepared.ok) errors.push({ path: `records.${index}.${prepared.error.path}`, message: prepared.error.message });
    }
    if (errors.length > 0) throw ApiError.unprocessable(`${errors.length} row(s) need attention. Nothing was saved.`, errors);
    const saved: MilkRecord[] = [];
    for (const record of input.records) {
      const id = await repo.insertMilk(values(record, user), client).catch(duplicate);
      saved.push(await get(id, user, client));
    }
    await syncStock(input.records.map((record) => ({ date: record.record_date, session: record.session })), client);
    return saved;
  });
}

/** Supervisors and managers edit any record; a milker can fix only their own record of today. */
export async function update(id: number, input: UpdateMilkRecordInput, user: AuthUser, audit: AuditContext): Promise<MilkRecord> {
  return withTransaction(async (client) => {
    await client.query("SELECT id FROM daily_milk_records WHERE id = $1 FOR UPDATE", [id]);
    const before = await get(id, user, client);
    if (!hasPermission(user, "milk-records:write") && before.record_date !== todayInBusinessTz()) {
      throw ApiError.forbidden("You can change only today's records. Ask the supervisor to fix older ones.");
    }
    const quantity = dec(input.quantity_liters ?? before.quantity_liters);
    const reason = input.no_milk_reason !== undefined ? input.no_milk_reason : quantity.isZero() ? before.no_milk_reason : null;
    if (quantity.isZero() && !reason) throw ApiError.unprocessable("Say why there was no milk", [{ path: "no_milk_reason", message: "Say why there was no milk" }]);
    await repo.updateMilk(id, quantity.toFixed(3), quantity.isZero() ? reason : null, client);
    await syncStock([{ date: before.record_date, session: before.session }], client);
    const after = await get(id, user, client);
    await writeAudit(audit, { action: "milk_records.update", entity: "daily_milk_records", entityId: id, before, after }, client);
    return after;
  });
}

export async function remove(id: number, user: AuthUser, audit: AuditContext): Promise<void> {
  await withTransaction(async (client) => {
    await client.query("SELECT id FROM daily_milk_records WHERE id = $1 FOR UPDATE", [id]);
    const before = await get(id, user, client);
    await repo.deleteMilk(id, client);
    await syncStock([{ date: before.record_date, session: before.session }], client);
    await writeAudit(audit, { action: "milk_records.delete", entity: "daily_milk_records", entityId: id, before }, client);
  });
}

/**
 * The milking grid: cows on the farm (and any cow already recorded that day) with their record,
 * pre-filled with each cow's last litres for the session so a normal day is one tap.
 */
export async function sheet(date: string | undefined, session: Session): Promise<MilkSheet> {
  const day = date ?? todayInBusinessTz();
  const cows = await query<{ cow_id: number; cow_name: string; breed: string; status: "active" | "dry" | "sold" | "dead"; suggested: string | null }>(
    `SELECT c.id AS cow_id, c.name AS cow_name, c.breed, c.status,
       (SELECT m.quantity_liters FROM daily_milk_records m WHERE m.cow_id = c.id AND m.session = $2 AND m.record_date < $1
        ORDER BY m.record_date DESC LIMIT 1) AS suggested
     FROM cows c
     WHERE c.status IN ('active', 'dry')
        OR EXISTS (SELECT 1 FROM daily_milk_records m WHERE m.cow_id = c.id AND m.record_date = $1 AND m.session = $2)
     ORDER BY CASE c.status WHEN 'active' THEN 0 WHEN 'dry' THEN 1 ELSE 2 END, c.name`,
    [day, session],
  );
  const records = await query<repo.MilkRow>(`${repo.MILK_SELECT} WHERE m.record_date = $1 AND m.session = $2`, [day, session]);
  const byCow = new Map(records.map((row) => [row.cow_id, repo.toMilkRecord(row)]));
  return {
    date: day,
    session,
    rows: cows.map((cow) => ({
      cow_id: cow.cow_id,
      cow_name: cow.cow_name,
      breed: cow.breed,
      status: cow.status,
      suggested_qty: cow.status === "dry" ? 0 : litres(cow.suggested ?? "0"),
      record: byCow.get(cow.cow_id) ?? null,
    })),
  };
}
