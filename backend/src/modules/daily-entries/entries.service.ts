import type { BulkEntriesInput, CreateEntryInput, Entry, EntriesQuery, FieldError, Pagination, UpdateEntryInput } from "@milk/shared";
import { isPgError } from "../../db/pgErrors.js";
import { queryOne, type Queryable } from "../../db/query.js";
import { withTransaction } from "../../db/transaction.js";
import { ApiError } from "../../kernel/ApiError.js";
import { todayInBusinessTz } from "../../kernel/dates.js";
import { formatDay } from "../../kernel/format.js";
import { buildPagination } from "../../kernel/pagination.js";
import { writeAudit, type AuditContext } from "../audit-logs/audit.repository.js";
import { findPlanOn } from "../customer-plans/plans.repository.js";
import { syncStock } from "../daily-stock/stockSync.js";
import * as repo from "./entries.repository.js";
import { resolveEntry, type EntryValues } from "./entryRules.js";

type Prepared = { ok: true; values: EntryValues } | { ok: false; status: 409 | 422; error: FieldError };

/** Applies every rule to one new entry without writing it. */
async function prepare(input: CreateEntryInput, today: string, db: Queryable): Promise<Prepared> {
  if (input.entry_date > today) {
    return { ok: false, status: 422, error: { path: "entry_date", message: "Milk entries cannot be in the future" } };
  }
  const customer = await queryOne<{ name: string; is_active: boolean }>(
    "SELECT name, is_active FROM customers WHERE id = $1",
    [input.customer_id],
    db,
  );
  if (!customer) return { ok: false, status: 422, error: { path: "customer_id", message: "Choose an existing customer" } };
  if (!customer.is_active) {
    return { ok: false, status: 409, error: { path: "customer_id", message: `${customer.name} is marked inactive` } };
  }
  const plan = await findPlanOn(input.customer_id, input.entry_date, today, db);
  if (!plan) {
    return { ok: false, status: 409, error: { path: "customer_id", message: `${customer.name} has no milk plan on ${formatDay(input.entry_date)}` } };
  }
  if (await repo.entryExists(input.customer_id, input.entry_date, input.session, db)) {
    return {
      ok: false,
      status: 409,
      error: { path: "session", message: `${customer.name} already has a ${input.session} entry on ${formatDay(input.entry_date)}` },
    };
  }
  const resolved = resolveEntry(input, plan);
  return resolved.ok ? resolved : { ok: false, status: 422, error: resolved.error };
}

function duplicateConflict(error: unknown): never {
  if (isPgError(error) && error.code === "23505") {
    throw ApiError.conflict("An entry for this customer, date and session was just saved by someone else");
  }
  throw error;
}

export async function get(id: number, db?: Queryable): Promise<Entry> {
  const row = await repo.findEntry(id, db);
  if (!row) throw ApiError.notFound("Milk entry not found");
  return repo.toEntry(row);
}

export async function list(q: EntriesQuery): Promise<{ rows: Entry[]; pagination: Pagination }> {
  const { rows, total } = await repo.listEntries(q);
  return { rows: rows.map(repo.toEntry), pagination: buildPagination(q, total) };
}

export async function create(input: CreateEntryInput): Promise<Entry> {
  return withTransaction(async (client) => {
    const prepared = await prepare(input, todayInBusinessTz(), client);
    if (!prepared.ok) throw new ApiError(prepared.status, prepared.error.message, [prepared.error]);
    const id = await repo.insertEntry(input, prepared.values, client).catch(duplicateConflict);
    await syncStock([{ date: input.entry_date, session: input.session }], client);
    return get(id, client);
  });
}

/** All-or-nothing: if any row breaks a rule, nothing is saved and every bad row is listed by index. */
export async function createBulk(input: BulkEntriesInput): Promise<Entry[]> {
  return withTransaction(async (client) => {
    const today = todayInBusinessTz();
    const errors: FieldError[] = [];
    const seen = new Set<string>();
    const ready: { input: CreateEntryInput; values: EntryValues }[] = [];
    for (const [index, entry] of input.entries.entries()) {
      const key = `${entry.customer_id}|${entry.entry_date}|${entry.session}`;
      if (seen.has(key)) {
        errors.push({ path: `entries.${index}.session`, message: "This customer, date and session appears twice in the list" });
        continue;
      }
      seen.add(key);
      const prepared = await prepare(entry, today, client);
      if (prepared.ok) ready.push({ input: entry, values: prepared.values });
      else errors.push({ path: `entries.${index}.${prepared.error.path}`, message: prepared.error.message });
    }
    if (errors.length > 0) {
      throw ApiError.unprocessable(`${errors.length} row(s) need attention. Nothing was saved.`, errors);
    }
    const ids: number[] = [];
    for (const item of ready) ids.push(await repo.insertEntry(item.input, item.values, client).catch(duplicateConflict));
    await syncStock(ready.map((item) => ({ date: item.input.entry_date, session: item.input.session })), client);
    // One transaction client runs one query at a time, so read the saved rows in sequence.
    const saved: Entry[] = [];
    for (const id of ids) saved.push(await get(id, client));
    return saved;
  });
}

/** Edits an unbilled entry. The captured rate is kept unless a new rate is sent. */
export async function update(id: number, input: UpdateEntryInput, audit: AuditContext): Promise<Entry> {
  return withTransaction(async (client) => {
    const locked = await repo.lockEntry(id, client);
    if (!locked) throw ApiError.notFound("Milk entry not found");
    if (locked.bill_id !== null) {
      throw ApiError.conflict("This entry is already on a bill and cannot be changed. Cancel the bill first if it is wrong.");
    }
    const before = await get(id, client);
    const status = input.status ?? before.status;
    const plan = await findPlanOn(before.customer_id, before.entry_date, todayInBusinessTz(), client);
    const reopened = before.status === "absent" && status === "present" && input.milk_quantity === undefined;
    if (reopened && !plan) {
      throw ApiError.unprocessable("Enter the litres", [{ path: "milk_quantity", message: "Enter the litres taken" }]);
    }
    const resolved = resolveEntry(
      {
        session: before.session,
        status,
        milk_quantity: reopened ? undefined : (input.milk_quantity ?? before.milk_quantity),
        rate_at_time: input.rate_at_time ?? before.rate_at_time,
        fulfillment_mode: input.fulfillment_mode ?? before.fulfillment_mode,
        amount: input.amount,
      },
      {
        morning_qty: String(plan?.morning_qty ?? 0),
        evening_qty: String(plan?.evening_qty ?? 0),
        price_agreed: String(before.rate_at_time),
        is_home_delivery: before.fulfillment_mode === "home_delivery",
      },
    );
    if (!resolved.ok) throw ApiError.unprocessable(resolved.error.message, [resolved.error]);
    await repo.updateEntryValues(id, resolved.values, client);
    await syncStock([{ date: before.entry_date, session: before.session }], client);
    const after = await get(id, client);
    await writeAudit(audit, { action: "daily_entries.update", entity: "daily_entries", entityId: id, before, after }, client);
    return after;
  });
}

export function markAbsent(id: number, audit: AuditContext): Promise<Entry> {
  return update(id, { status: "absent" }, audit);
}

export async function remove(id: number, audit: AuditContext): Promise<void> {
  await withTransaction(async (client) => {
    const locked = await repo.lockEntry(id, client);
    if (!locked) throw ApiError.notFound("Milk entry not found");
    if (locked.bill_id !== null) throw ApiError.conflict("This entry is already on a bill and cannot be deleted");
    const before = await get(id, client);
    await repo.deleteEntry(id, client);
    await syncStock([{ date: before.entry_date, session: before.session }], client);
    await writeAudit(audit, { action: "daily_entries.delete", entity: "daily_entries", entityId: id, before }, client);
  });
}
