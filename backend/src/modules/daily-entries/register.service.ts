import type { CustomerCalendar, EntrySummary, MissingEntry, Register, Session } from "@milk/shared";
import { query } from "../../db/query.js";
import { ApiError } from "../../kernel/ApiError.js";
import { addDays, daysInclusive, todayInBusinessTz } from "../../kernel/dates.js";
import { dec, litres, money } from "../../kernel/money.js";
import { ensureExists } from "../customers/customers.service.js";
import { ENTRY_SELECT, toEntry, type EntryRow } from "./entries.repository.js";

interface PlannedRow {
  customer_id: number;
  customer_name: string;
  whatsapp_no: string;
  address: string;
  plan_id: number;
  session: Session;
  planned_qty: string;
  rate: string;
  is_home_delivery: boolean;
  model: string;
}

/** Active customers whose plan covers the date, one row per session asked for. */
function plannedRows(date: string, sessions: readonly Session[]): Promise<PlannedRow[]> {
  return query<PlannedRow>(
    `SELECT c.id AS customer_id, c.name AS customer_name, c.whatsapp_no, c.address, p.id AS plan_id, s.session,
       CASE WHEN s.session = 'morning' THEN p.morning_qty ELSE p.evening_qty END AS planned_qty,
       p.price_agreed AS rate, p.is_home_delivery, p.model
     FROM customers c
     JOIN customer_plans p ON p.customer_id = c.id AND p.start_date <= $1::date AND (p.end_date IS NULL OR p.end_date >= $1::date)
     CROSS JOIN unnest($2::text[]) AS s(session)
     WHERE c.is_active
     ORDER BY c.name, c.id, s.session`,
    [date, sessions],
  );
}

function sessionsFor(session: Session | undefined): Session[] {
  return session ? [session] : ["morning", "evening"];
}

/**
 * The daily register for one date and session: everyone expected to take milk
 * (planned litres above 0) plus anyone who already has an entry, with that entry.
 */
export async function register(date: string | undefined, session: Session): Promise<Register> {
  const day = date ?? todayInBusinessTz();
  const planned = await plannedRows(day, [session]);
  const entries = await query<EntryRow>(`${ENTRY_SELECT} WHERE e.entry_date = $1 AND e.session = $2`, [day, session]);
  const byCustomer = new Map(entries.map((row) => [row.customer_id, toEntry(row)]));
  const rows = planned
    .filter((row) => dec(row.planned_qty).gt(0) || byCustomer.has(row.customer_id))
    .map((row) => ({
      customer_id: row.customer_id,
      customer_name: row.customer_name,
      whatsapp_no: row.whatsapp_no,
      address: row.address,
      plan_id: row.plan_id,
      planned_qty: litres(row.planned_qty),
      rate: money(row.rate),
      is_home_delivery: row.is_home_delivery,
      entry: byCustomer.get(row.customer_id) ?? null,
    }));
  return { date: day, session, rows };
}

/** Expected customer sessions (active, plan covers the day, planned litres above 0) with no entry yet. */
export async function missing(date: string | undefined, session: Session | undefined): Promise<MissingEntry[]> {
  const day = date ?? todayInBusinessTz();
  const planned = await plannedRows(day, sessionsFor(session));
  const existing = await query<{ customer_id: number; session: Session }>(
    "SELECT customer_id, session FROM daily_entries WHERE entry_date = $1",
    [day],
  );
  const done = new Set(existing.map((row) => `${row.customer_id}|${row.session}`));
  return planned
    .filter((row) => dec(row.planned_qty).gt(0) && !done.has(`${row.customer_id}|${row.session}`))
    .map((row) => ({
      customer_id: row.customer_id,
      customer_name: row.customer_name,
      address: row.address,
      session: row.session,
      planned_qty: litres(row.planned_qty),
      is_home_delivery: row.is_home_delivery,
    }));
}

interface TotalsRow {
  session: Session;
  entries: number;
  present: number;
  absent: number;
  litres: string;
  amount: string;
  home_litres: string;
  pickup_litres: string;
}

export async function summary(date: string | undefined, session: Session | undefined): Promise<EntrySummary> {
  const day = date ?? todayInBusinessTz();
  const rows = await query<TotalsRow>(
    `SELECT session, count(*)::int AS entries,
       count(*) FILTER (WHERE status = 'present')::int AS present, count(*) FILTER (WHERE status = 'absent')::int AS absent,
       COALESCE(sum(milk_quantity), 0) AS litres, COALESCE(sum(amount), 0) AS amount,
       COALESCE(sum(milk_quantity) FILTER (WHERE fulfillment_mode = 'home_delivery'), 0) AS home_litres,
       COALESCE(sum(milk_quantity) FILTER (WHERE fulfillment_mode = 'pickup'), 0) AS pickup_litres
     FROM daily_entries WHERE entry_date = $1 GROUP BY session`,
    [day],
  );
  const toTotals = (items: TotalsRow[]) => ({
    entries: items.reduce((n, r) => n + r.entries, 0),
    present: items.reduce((n, r) => n + r.present, 0),
    absent: items.reduce((n, r) => n + r.absent, 0),
    litres: litres(items.reduce((t, r) => t.plus(r.litres), dec(0))),
    amount: money(items.reduce((t, r) => t.plus(r.amount), dec(0))),
    home_delivery_litres: litres(items.reduce((t, r) => t.plus(r.home_litres), dec(0))),
    pickup_litres: litres(items.reduce((t, r) => t.plus(r.pickup_litres), dec(0))),
  });
  const chosen = session ? rows.filter((row) => row.session === session) : rows;
  return {
    date: day,
    session: session ?? null,
    totals: toTotals(chosen),
    by_session: { morning: toTotals(rows.filter((r) => r.session === "morning")), evening: toTotals(rows.filter((r) => r.session === "evening")) },
    missing: (await missing(day, session)).length,
  };
}

const MAX_CALENDAR_DAYS = 731;

/** Day-by-day milk for one customer (default: the last 12 months), for the profile activity grid. */
export async function calendar(customerId: number, startDate?: string, endDate?: string): Promise<CustomerCalendar> {
  await ensureExists(customerId);
  const end = endDate ?? todayInBusinessTz();
  const start = startDate ?? addDays(end, -364);
  if (start > end) throw ApiError.unprocessable("The start date must be before the end date", [{ path: "startDate", message: "Pick an earlier start date" }]);
  if (daysInclusive(start, end) > MAX_CALENDAR_DAYS) {
    throw ApiError.unprocessable("Choose at most two years", [{ path: "startDate", message: "Choose at most two years" }]);
  }
  const rows = await query<{ id: number; entry_date: string; session: Session; milk_quantity: string; status: "present" | "absent"; amount: string }>(
    `SELECT id, entry_date, session, milk_quantity, status, amount FROM daily_entries
     WHERE customer_id = $1 AND entry_date BETWEEN $2 AND $3 ORDER BY entry_date, session`,
    [customerId, start, end],
  );
  const days = new Map<string, CustomerCalendar["days"][number]>();
  for (const row of rows) {
    const day = days.get(row.entry_date) ?? { date: row.entry_date, morning: null, evening: null, litres: 0, amount: 0 };
    day[row.session] = { id: row.id, quantity: litres(row.milk_quantity), status: row.status, amount: money(row.amount) };
    day.litres = litres(dec(day.litres).plus(row.milk_quantity));
    day.amount = money(dec(day.amount).plus(row.amount));
    days.set(row.entry_date, day);
  }
  const list = [...days.values()];
  return {
    customer_id: customerId,
    start_date: start,
    end_date: end,
    days: list,
    totals: {
      litres: litres(list.reduce((t, d) => t.plus(d.litres), dec(0))),
      amount: money(list.reduce((t, d) => t.plus(d.amount), dec(0))),
      days_with_milk: list.filter((d) => d.litres > 0).length,
      present_sessions: rows.filter((r) => r.status === "present").length,
      absent_sessions: rows.filter((r) => r.status === "absent").length,
    },
  };
}
