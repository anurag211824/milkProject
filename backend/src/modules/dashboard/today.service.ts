import type { AuthUser, DashboardAlert, DashboardToday, Session } from "@milk/shared";
import { query, queryOne } from "../../db/query.js";
import { hourInBusinessTz, todayInBusinessTz } from "../../kernel/dates.js";
import { dec, litres, money } from "../../kernel/money.js";
import { hasAnyPermission } from "../../kernel/permissions.js";
import { day as attendanceDay } from "../attendance/attendance.service.js";
import { OPEN_SQL } from "../bills/bills.repository.js";
import { upcoming } from "../cow-health-records/health.service.js";
import { statusSummary } from "../cows/cows.service.js";
import { missing } from "../daily-entries/register.service.js";
import { summary as deliverySummary } from "../deliveries/deliveries.service.js";

const SESSION_WORD: Readonly<Record<Session, string>> = { morning: "Morning", evening: "Evening" };
/** A session's work is "late" after these hours (business time). */
const REGISTER_LATE: Readonly<Record<Session, number>> = { morning: 0, evening: 15 };
const MILKING_LATE: Readonly<Record<Session, number>> = { morning: 10, evening: 20 };
const DELIVERY_LATE: Readonly<Record<Session, number>> = { morning: 11, evening: 21 };

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
const rupees = (value: number) => `Rs. ${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(value)}`;

async function milkProduced(day: string) {
  const rows = await query<{ session: Session; litres: string }>(
    "SELECT session, COALESCE(sum(quantity_liters), 0) AS litres FROM daily_milk_records WHERE record_date = $1 GROUP BY session",
    [day],
  );
  const cows = await queryOne<{ count: number; morning_records: number; evening_records: number }>(
    `SELECT count(DISTINCT cow_id) FILTER (WHERE quantity_liters > 0)::int AS count,
       count(*) FILTER (WHERE session = 'morning')::int AS morning_records, count(*) FILTER (WHERE session = 'evening')::int AS evening_records
     FROM daily_milk_records WHERE record_date = $1`,
    [day],
  );
  const pick = (session: Session) => dec(rows.find((r) => r.session === session)?.litres ?? "0");
  return {
    totals: { morning: litres(pick("morning")), evening: litres(pick("evening")), total: litres(pick("morning").plus(pick("evening"))), cows_milked: cows?.count ?? 0 },
    records: { morning: cows?.morning_records ?? 0, evening: cows?.evening_records ?? 0 },
  };
}

async function milkGiven(day: string) {
  const rows = await query<{ session: Session; litres: string }>(
    "SELECT session, COALESCE(sum(milk_quantity), 0) AS litres FROM daily_entries WHERE entry_date = $1 AND status = 'present' GROUP BY session",
    [day],
  );
  const people = await queryOne<{ customers: number; absent: number }>(
    `SELECT count(DISTINCT customer_id) FILTER (WHERE status = 'present')::int AS customers, count(*) FILTER (WHERE status = 'absent')::int AS absent
     FROM daily_entries WHERE entry_date = $1`,
    [day],
  );
  const pick = (session: Session) => dec(rows.find((r) => r.session === session)?.litres ?? "0");
  return {
    morning: litres(pick("morning")), evening: litres(pick("evening")), total: litres(pick("morning").plus(pick("evening"))),
    customers: people?.customers ?? 0, absent: people?.absent ?? 0,
  };
}

/** Today's work at a glance, with alerts only for screens the viewer may open. */
export async function today(viewer: AuthUser): Promise<DashboardToday> {
  const day = todayInBusinessTz();
  const hour = hourInBusinessTz();
  const produced = await milkProduced(day);
  const given = await milkGiven(day);
  const registerMissing = { morning: (await missing(day, "morning")).length, evening: (await missing(day, "evening")).length };
  const delivery = await deliverySummary(day);
  const sheet = await attendanceDay(day);
  const sessions: Session[] = ["morning", "evening"];
  const alerts: DashboardAlert[] = [];

  if (hasAnyPermission(viewer, ["daily-entries:read", "daily-entries:write"])) {
    for (const session of sessions) {
      const count = registerMissing[session];
      if (count > 0 && hour >= REGISTER_LATE[session]) {
        alerts.push({ kind: "register", tone: "warning", message: `${SESSION_WORD[session]} register: ${plural(count, "customer", "customers")} not entered yet`, link: `/register?session=${session}` });
      }
    }
  }
  if (hasAnyPermission(viewer, ["milk-records:read", "milk-records:write", "milk-records:own"])) {
    const herd = await statusSummary();
    for (const session of sessions) {
      if (herd.active > 0 && produced.records[session] === 0 && hour >= MILKING_LATE[session]) {
        alerts.push({ kind: "milking", tone: "warning", message: `${SESSION_WORD[session]} milking is not recorded yet`, link: `/milk?session=${session}` });
      }
    }
  }
  if (hasAnyPermission(viewer, ["deliveries:read", "deliveries:write"])) {
    for (const session of sessions) {
      const pending = delivery.home_delivery[session].pending;
      if (pending > 0 && hour >= DELIVERY_LATE[session]) {
        alerts.push({ kind: "deliveries", tone: "warning", message: `${SESSION_WORD[session]}: ${plural(pending, "delivery is", "deliveries are")} not marked done`, link: `/deliveries?session=${session}` });
      }
    }
  }
  if (hasAnyPermission(viewer, ["attendance:write"]) && sheet.counts.not_marked > 0) {
    alerts.push({ kind: "attendance", tone: "info", message: `Attendance: ${plural(sheet.counts.not_marked, "person", "people")} not marked today`, link: "/attendance" });
  }
  if (hasAnyPermission(viewer, ["cow-health:read"])) {
    const herd = await statusSummary();
    if (herd.sick_now > 0) alerts.push({ kind: "health", tone: "danger", message: `${plural(herd.sick_now, "cow is", "cows are")} sick or under treatment`, link: "/health" });
    const due = (await upcoming(day, day)).length;
    if (due > 0) alerts.push({ kind: "health", tone: "warning", message: `${plural(due, "cow needs", "cows need")} a checkup today or is late`, link: "/health?tab=due" });
  }
  if (hasAnyPermission(viewer, ["bills:read"])) {
    const overdue = await queryOne<{ count: number; amount: string }>(
      `SELECT count(*)::int AS count, COALESCE(sum(b.total_charge - b.amount_paid), 0) AS amount FROM bills b WHERE ${OPEN_SQL} AND b.due_date < $1`,
      [day],
    );
    if ((overdue?.count ?? 0) > 0) {
      alerts.push({ kind: "bills", tone: "danger", message: `${plural(overdue?.count ?? 0, "bill is", "bills are")} overdue (${rupees(money(overdue?.amount ?? "0"))})`, link: "/bills?state=overdue" });
    }
  }

  return {
    date: day,
    milk_produced: produced.totals,
    milk_given: given,
    register_missing: registerMissing,
    deliveries: {
      pending: delivery.home_delivery.morning.pending + delivery.home_delivery.evening.pending,
      done: delivery.home_delivery.morning.done + delivery.home_delivery.evening.done,
    },
    pickups: {
      pending: delivery.pickup.morning.pending + delivery.pickup.evening.pending,
      done: delivery.pickup.morning.done + delivery.pickup.evening.done,
    },
    attendance: sheet.counts,
    alerts,
  };
}
