import type {
  Cow, CowStatus, CowStatusInput, CowStatusSummary, CowsQuery, CreateCowInput, Pagination, ProductionSummary, UpdateCowInput,
} from "@milk/shared";
import { query, queryOne, type Queryable } from "../../db/query.js";
import { withTransaction } from "../../db/transaction.js";
import { ApiError } from "../../kernel/ApiError.js";
import { addDays, daysInclusive, todayInBusinessTz } from "../../kernel/dates.js";
import { dec, litres } from "../../kernel/money.js";
import { buildPagination } from "../../kernel/pagination.js";
import { writeAudit, type AuditContext } from "../audit-logs/audit.repository.js";
import * as repo from "./cows.repository.js";

export async function list(q: CowsQuery): Promise<{ rows: Cow[]; pagination: Pagination }> {
  const { rows, total } = await repo.listCows(q, todayInBusinessTz());
  return { rows: rows.map(repo.toCow), pagination: buildPagination(q, total) };
}

export async function get(id: number, db?: Queryable): Promise<Cow> {
  const row = await repo.findCow(id, todayInBusinessTz(), db);
  if (!row) throw ApiError.notFound("Cow not found");
  return repo.toCow(row);
}

export async function ensureCow(id: number): Promise<void> {
  if (!(await queryOne<{ id: number }>("SELECT id FROM cows WHERE id = $1", [id]))) throw ApiError.notFound("Cow not found");
}

function checkDates(dateOfBirth: string, purchaseDate: string): void {
  const today = todayInBusinessTz();
  if (dateOfBirth > today) throw ApiError.unprocessable("The birth date is in the future", [{ path: "date_of_birth", message: "Pick a past date" }]);
  if (purchaseDate > today) throw ApiError.unprocessable("The purchase date is in the future", [{ path: "purchase_date", message: "Pick a past date" }]);
  if (purchaseDate < dateOfBirth) throw ApiError.unprocessable("Bought before it was born? Check the dates", [{ path: "purchase_date", message: "Must be on or after the birth date" }]);
}

export async function create(input: CreateCowInput, audit: AuditContext): Promise<Cow> {
  checkDates(input.date_of_birth, input.purchase_date);
  return withTransaction(async (client) => {
    const id = await repo.insertCow(input, client);
    const cow = await get(id, client);
    await writeAudit(audit, { action: "cows.create", entity: "cows", entityId: id, after: cow }, client);
    return cow;
  });
}

export async function update(id: number, input: UpdateCowInput, audit: AuditContext): Promise<Cow> {
  return withTransaction(async (client) => {
    if (!(await repo.lockCow(id, client))) throw ApiError.notFound("Cow not found");
    const before = await get(id, client);
    const next = {
      name: input.name ?? before.name,
      breed: input.breed ?? before.breed,
      date_of_birth: input.date_of_birth ?? before.date_of_birth,
      purchase_date: input.purchase_date ?? before.purchase_date,
      purchase_price: input.purchase_price ?? before.purchase_price,
    };
    checkDates(next.date_of_birth, next.purchase_date);
    await repo.updateCow(id, next, client);
    const after = await get(id, client);
    await writeAudit(audit, { action: "cows.update", entity: "cows", entityId: id, before, after }, client);
    return after;
  });
}

/** Active and dry switch freely; sold and dead are final (the cow's history is kept, never deleted). */
const ALLOWED: Readonly<Record<CowStatus, readonly CowStatus[]>> = {
  active: ["dry", "sold", "dead"],
  dry: ["active", "sold", "dead"],
  sold: [],
  dead: [],
};

export async function setStatus(id: number, input: CowStatusInput, audit: AuditContext): Promise<Cow> {
  return withTransaction(async (client) => {
    const cow = await repo.lockCow(id, client);
    if (!cow) throw ApiError.notFound("Cow not found");
    if (cow.status === input.status) return get(id, client);
    if (!ALLOWED[cow.status].includes(input.status)) {
      throw ApiError.conflict(`${cow.name} is marked ${cow.status}; that cannot be changed. Its records are kept for history.`);
    }
    await repo.setCowStatus(id, input.status, client);
    await writeAudit(
      audit,
      { action: "cows.status", entity: "cows", entityId: id, before: { status: cow.status }, after: { status: input.status, note: input.note ?? null } },
      client,
    );
    return get(id, client);
  });
}

export async function statusSummary(): Promise<CowStatusSummary> {
  const rows = await query<{ status: CowStatus; count: number }>("SELECT status, count(*)::int AS count FROM cows GROUP BY status");
  const sick = await queryOne<{ count: number }>(
    `SELECT count(*)::int AS count FROM cows c
     JOIN LATERAL (SELECT health_status FROM cow_health_records hr WHERE hr.cow_id = c.id ORDER BY checked_on DESC, id DESC LIMIT 1) h ON true
     WHERE c.status IN ('active', 'dry') AND h.health_status IN ('sick', 'under_treatment')`,
  );
  const count = (status: CowStatus) => rows.find((row) => row.status === status)?.count ?? 0;
  return {
    active: count("active"), dry: count("dry"), sold: count("sold"), dead: count("dead"),
    in_herd: count("active") + count("dry"), sick_now: sick?.count ?? 0,
  };
}

const MAX_DAYS = 731;

/** Production statistics and day-by-day litres (default: last 12 months) for the cow's profile grid. */
export async function production(id: number, startDate?: string, endDate?: string): Promise<ProductionSummary> {
  await ensureCow(id);
  const end = endDate ?? todayInBusinessTz();
  const start = startDate ?? addDays(end, -364);
  if (start > end || daysInclusive(start, end) > MAX_DAYS) {
    throw ApiError.unprocessable("Choose a range of up to two years", [{ path: "startDate", message: "Choose a range of up to two years" }]);
  }
  const rows = await query<{ record_date: string; session: "morning" | "evening"; quantity_liters: string; no_milk_reason: string | null }>(
    `SELECT record_date, session, quantity_liters, no_milk_reason FROM daily_milk_records
     WHERE cow_id = $1 AND record_date BETWEEN $2 AND $3 ORDER BY record_date, session`,
    [id, start, end],
  );
  const days = new Map<string, ProductionSummary["days"][number]>();
  for (const row of rows) {
    const day = days.get(row.record_date) ?? { date: row.record_date, morning: null, evening: null, litres: 0, no_milk_reason: null };
    day[row.session] = litres(row.quantity_liters);
    day.litres = litres(dec(day.litres).plus(row.quantity_liters));
    if (row.no_milk_reason) day.no_milk_reason = row.no_milk_reason;
    days.set(row.record_date, day);
  }
  const list = [...days.values()];
  const total = list.reduce((t, d) => t.plus(d.litres), dec(0));
  const sessionAverage = (session: "morning" | "evening") => {
    const values = rows.filter((r) => r.session === session).map((r) => dec(r.quantity_liters));
    return values.length === 0 ? 0 : litres(values.reduce((t, v) => t.plus(v), dec(0)).div(values.length));
  };
  const windowSum = (from: string, to: string) => litres(list.filter((d) => d.date >= from && d.date <= to).reduce((t, d) => t.plus(d.litres), dec(0)));
  const best = list.reduce<{ date: string; litres: number } | null>((top, d) => (!top || d.litres > top.litres ? { date: d.date, litres: d.litres } : top), null);
  return {
    cow_id: id,
    start_date: start,
    end_date: end,
    total_litres: litres(total),
    recorded_days: list.length,
    average_per_day: list.length === 0 ? 0 : litres(total.div(list.length)),
    average_per_session: { morning: sessionAverage("morning"), evening: sessionAverage("evening") },
    best_day: best && best.litres > 0 ? best : null,
    no_milk_sessions: rows.filter((r) => dec(r.quantity_liters).isZero()).length,
    last_7_days: windowSum(addDays(end, -6), end),
    previous_7_days: windowSum(addDays(end, -13), addDays(end, -7)),
    days: list,
  };
}

/** Rejects new milk or feed records for cows that are sold or dead. */
export async function assertCowOnFarm(cowId: number, db?: Queryable): Promise<string> {
  const cow = await repo.cowAcceptsRecords(cowId, db);
  if (!cow) throw ApiError.unprocessable("Cow not found", [{ path: "cow_id", message: "Choose an existing cow" }]);
  if (cow.status === "sold" || cow.status === "dead") {
    throw ApiError.conflict(`${cow.name} is ${cow.status}; new records cannot be added (its history is kept)`);
  }
  return cow.name;
}

