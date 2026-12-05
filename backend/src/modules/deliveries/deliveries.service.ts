import type { AuthUser, CompleteDeliveryInput, Delivery, DeliveriesQuery, DeliverySummary, Pagination, Session } from "@milk/shared";
import { query, queryOne, type Queryable } from "../../db/query.js";
import { withTransaction } from "../../db/transaction.js";
import { ApiError } from "../../kernel/ApiError.js";
import { todayInBusinessTz } from "../../kernel/dates.js";
import { dec, litres } from "../../kernel/money.js";
import type { SqlFilter } from "../../kernel/pagination.js";
import { buildPagination, pageOffset } from "../../kernel/pagination.js";
import { canAccessAll } from "../../kernel/permissions.js";
import { writeAudit, type AuditContext } from "../audit-logs/audit.repository.js";
import { ENTRY_SELECT, entryFilter, toEntry, type EntryRow } from "../daily-entries/entries.repository.js";

export function toDelivery(row: EntryRow): Delivery {
  const done = row.fulfillment_mode === "home_delivery" ? row.delivered_at !== null : row.pickup_confirmed_at !== null;
  return { ...toEntry(row), address: row.address, whatsapp_no: row.whatsapp_no, state: done ? "done" : "pending" };
}

/** Delivery boys see the work still to do plus what they delivered themselves, never others' history. */
function seesEverything(user: AuthUser): boolean {
  return canAccessAll(user, "deliveries:read", "deliveries:write");
}

function scopeToUser(filter: SqlFilter, user: AuthUser): void {
  if (seesEverything(user)) return;
  filter.raw("e.fulfillment_mode = 'home_delivery'");
  filter.add("(e.delivered_at IS NULL OR e.delivered_by = ?)", user.id);
}

function stateFilter(filter: SqlFilter, state: "pending" | "done" | undefined): void {
  if (state === "pending") filter.raw("(CASE WHEN e.fulfillment_mode = 'home_delivery' THEN e.delivered_at ELSE e.pickup_confirmed_at END) IS NULL");
  if (state === "done") filter.raw("(CASE WHEN e.fulfillment_mode = 'home_delivery' THEN e.delivered_at ELSE e.pickup_confirmed_at END) IS NOT NULL");
}

export async function list(q: DeliveriesQuery, user: AuthUser): Promise<{ rows: Delivery[]; pagination: Pagination }> {
  const filter = entryFilter({ ...q, customer_id: undefined });
  if (q.employee_id) filter.add("e.delivered_by = ?", q.employee_id);
  stateFilter(filter, q.state);
  scopeToUser(filter, user);
  const where = filter.where();
  const count = await queryOne<{ total: number }>(
    `SELECT count(*)::int AS total FROM daily_entries e JOIN customers c ON c.id = e.customer_id ${where}`,
    filter.params,
  );
  const limit = filter.param(q.limit);
  const offset = filter.param(pageOffset(q));
  const direction = q.order === "asc" ? "ASC" : "DESC";
  const rows = await query<EntryRow>(
    `${ENTRY_SELECT} ${where} ORDER BY e.entry_date ${direction}, e.session ${direction}, c.name, e.id LIMIT ${limit} OFFSET ${offset}`,
    filter.params,
  );
  return { rows: rows.map(toDelivery), pagination: buildPagination(q, count?.total ?? 0) };
}

/** A day's worklist (present entries only), pending first. Not paginated: it is one round. */
export async function dayList(
  mode: "home_delivery" | "pickup",
  date: string | undefined,
  session: Session | undefined,
  user: AuthUser,
): Promise<Delivery[]> {
  const filter = entryFilter({ date: date ?? todayInBusinessTz(), session, fulfillment_mode: mode, status: "present" });
  scopeToUser(filter, user);
  const done = mode === "home_delivery" ? "e.delivered_at" : "e.pickup_confirmed_at";
  const rows = await query<EntryRow>(
    `${ENTRY_SELECT} ${filter.where()} ORDER BY (${done} IS NOT NULL), e.session, c.name, e.id LIMIT 2000`,
    filter.params,
  );
  return rows.map(toDelivery);
}

export async function summary(date: string | undefined): Promise<DeliverySummary> {
  const day = date ?? todayInBusinessTz();
  const rows = await query<{ mode: "home_delivery" | "pickup"; session: Session; done: boolean; count: number; litres: string }>(
    `SELECT fulfillment_mode AS mode, session,
       (CASE WHEN fulfillment_mode = 'home_delivery' THEN delivered_at ELSE pickup_confirmed_at END) IS NOT NULL AS done,
       count(*)::int AS count, COALESCE(sum(milk_quantity), 0) AS litres
     FROM daily_entries WHERE entry_date = $1 AND status = 'present' GROUP BY 1, 2, 3`,
    [day],
  );
  const totals = (mode: "home_delivery" | "pickup", session: Session) => {
    const pick = (done: boolean) => rows.find((r) => r.mode === mode && r.session === session && r.done === done);
    return {
      pending: pick(false)?.count ?? 0,
      done: pick(true)?.count ?? 0,
      litres_pending: litres(dec(pick(false)?.litres ?? "0")),
      litres_done: litres(dec(pick(true)?.litres ?? "0")),
    };
  };
  return {
    date: day,
    home_delivery: { morning: totals("home_delivery", "morning"), evening: totals("home_delivery", "evening") },
    pickup: { morning: totals("pickup", "morning"), evening: totals("pickup", "evening") },
  };
}

async function load(entryId: number, db?: Queryable): Promise<EntryRow> {
  const row = await queryOne<EntryRow>(`${ENTRY_SELECT} WHERE e.id = $1`, [entryId], db);
  if (!row) throw ApiError.notFound("Delivery not found");
  return row;
}

export async function get(entryId: number, user: AuthUser): Promise<Delivery> {
  const row = await load(entryId);
  const visible = seesEverything(user) || (row.fulfillment_mode === "home_delivery" && (row.delivered_at === null || row.delivered_by === user.id));
  if (!visible) throw ApiError.notFound("Delivery not found");
  return toDelivery(row);
}

async function chooseDeliverer(user: AuthUser, requested: number | undefined, db: Queryable): Promise<number> {
  if (user.role === "delivery_boy") {
    if (requested !== undefined && requested !== user.id) throw ApiError.forbidden("You can only mark your own deliveries");
    return user.id;
  }
  if (requested === undefined) {
    throw ApiError.unprocessable("Choose who delivered it", [{ path: "delivered_by", message: "Choose the delivery person" }]);
  }
  const person = await queryOne<{ id: number }>(
    "SELECT id FROM employees WHERE id = $1 AND role = 'delivery_boy' AND is_active",
    [requested],
    db,
  );
  if (!person) throw ApiError.unprocessable("Choose an active delivery person", [{ path: "delivered_by", message: "Not an active delivery person" }]);
  return requested;
}

/** Marks a present home delivery as delivered. Doing it twice changes nothing. */
export async function complete(entryId: number, input: CompleteDeliveryInput, user: AuthUser, audit: AuditContext): Promise<Delivery> {
  return withTransaction(async (client) => {
    const locked = await queryOne<{ id: number }>("SELECT id FROM daily_entries WHERE id = $1 FOR UPDATE", [entryId], client);
    if (!locked) throw ApiError.notFound("Delivery not found");
    const row = await load(entryId, client);
    if (row.fulfillment_mode !== "home_delivery") throw ApiError.conflict("This customer collects from the dairy; confirm the pickup instead");
    if (row.status !== "present") throw ApiError.conflict("The customer was marked absent for this session");
    if (row.delivered_at !== null) return toDelivery(row);
    if (row.bill_id !== null) throw ApiError.conflict("This entry is already billed");
    const deliverer = await chooseDeliverer(user, input.delivered_by, client);
    await query("UPDATE daily_entries SET delivered_by = $2, delivered_at = now() WHERE id = $1", [entryId, deliverer], client);
    const after = await load(entryId, client);
    await writeAudit(audit, { action: "deliveries.complete", entity: "daily_entries", entityId: entryId, after: { delivered_by: deliverer } }, client);
    return toDelivery(after);
  });
}

/** Confirms a present pickup was collected. Doing it twice changes nothing. */
export async function confirmPickup(entryId: number, user: AuthUser): Promise<Delivery> {
  return withTransaction(async (client) => {
    const locked = await queryOne<{ id: number }>("SELECT id FROM daily_entries WHERE id = $1 FOR UPDATE", [entryId], client);
    if (!locked) throw ApiError.notFound("Pickup not found");
    const row = await load(entryId, client);
    if (row.fulfillment_mode !== "pickup") throw ApiError.conflict("This is a home delivery; mark it delivered instead");
    if (row.status !== "present") throw ApiError.conflict("The customer was marked absent for this session");
    if (row.pickup_confirmed_at === null) {
      await query("UPDATE daily_entries SET pickup_confirmed_at = now(), pickup_confirmed_by = $2 WHERE id = $1", [entryId, user.id], client);
    }
    return toDelivery(await load(entryId, client));
  });
}

export async function forEmployee(employeeId: number, q: DeliveriesQuery, user: AuthUser) {
  if (!seesEverything(user) && employeeId !== user.id) throw ApiError.forbidden("You can only see your own deliveries");
  const exists = await queryOne<{ id: number }>("SELECT id FROM employees WHERE id = $1", [employeeId]);
  if (!exists) throw ApiError.notFound("Employee not found");
  return list({ ...q, employee_id: employeeId, state: "done" }, user);
}
