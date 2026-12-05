import type { AuthUser, DashboardCowSummary, DashboardEmployeeSummary, DashboardSummary, Role } from "@milk/shared";
import { query, queryOne } from "../../db/query.js";
import { addDays, startOfMonth, todayInBusinessTz } from "../../kernel/dates.js";
import { dec, litres, money } from "../../kernel/money.js";
import { hasPermission } from "../../kernel/permissions.js";
import { day as attendanceDay } from "../attendance/attendance.service.js";
import { upcoming } from "../cow-health-records/health.service.js";
import { statusSummary } from "../cows/cows.service.js";
import { ranking } from "../milk-records/milkReports.service.js";
import * as charts from "./charts.service.js";
import { today } from "./today.service.js";

async function litresOn(day: string): Promise<number> {
  const row = await queryOne<{ litres: string }>("SELECT COALESCE(sum(quantity_liters), 0) AS litres FROM daily_milk_records WHERE record_date = $1", [day]);
  return litres(row?.litres ?? "0");
}

/** The herd now: status counts, sick cows, checkups due, today's milk and this month's best cows. */
export async function cowSummary(): Promise<DashboardCowSummary> {
  const day = todayInBusinessTz();
  const status = await statusSummary();
  const top = await ranking(startOfMonth(day), day);
  return {
    in_herd: status.in_herd,
    active: status.active,
    dry: status.dry,
    sick_now: status.sick_now,
    checkups_due: (await upcoming(day, addDays(day, 7))).length,
    litres_today: await litresOn(day),
    litres_yesterday: await litresOn(addDays(day, -1)),
    top_cows: top.cows.slice(0, 5).map((cow) => ({ cow_id: cow.cow_id, cow_name: cow.cow_name, litres: cow.litres, average_per_day: cow.average_per_day })),
  };
}

/** Staff now: who is working, today's attendance and this month's rate. */
export async function employeeSummary(): Promise<DashboardEmployeeSummary> {
  const day = todayInBusinessTz();
  const roles = await query<{ role: Role; count: number }>(
    "SELECT role, count(*)::int AS count FROM employees WHERE is_active GROUP BY role ORDER BY count(*) DESC, role",
  );
  const sheet = await attendanceDay(day);
  const month = await queryOne<{ worked: string | null; marked: number }>(
    `SELECT sum(CASE status WHEN 'present' THEN 1 WHEN 'leave' THEN 1 WHEN 'half_day' THEN 0.5 ELSE 0 END) AS worked, count(*)::int AS marked
     FROM employee_attendance WHERE attendance_date BETWEEN $1 AND $2`,
    [startOfMonth(day), day],
  );
  const marked = month?.marked ?? 0;
  return {
    working: roles.reduce((n, r) => n + r.count, 0),
    by_role: roles,
    today: sheet.counts,
    month_rate: marked === 0 ? null : Math.round((Number(month?.worked ?? 0) / marked) * 1000) / 10,
    not_marked_today: sheet.people.filter((p) => !p.record).map((p) => ({ employee_id: p.employee_id, employee_name: p.employee_name })),
  };
}

/** Everything the home screen needs in one request. Money is only included for reports:financial. */
export async function summary(viewer: AuthUser): Promise<DashboardSummary> {
  const day = todayInBusinessTz();
  const start = startOfMonth(day);
  const financial = hasPermission(viewer, "reports:financial");
  const produced = await charts.milkProduction(start, day);
  const given = await charts.milkSales(start, day);
  let money_: { sales: number; collected: number; expenses: number; staff_paid: number; profit: number } | null = null;
  let outstanding: DashboardSummary["outstanding"] = null;
  if (financial) {
    const sales = await charts.sales(start, day);
    const collected = await charts.collections(start, day);
    const costs = await charts.expenses(start, day);
    money_ = {
      sales: sales.total_amount,
      collected: collected.totals.total,
      expenses: costs.expenses,
      staff_paid: costs.staff_paid,
      profit: money(dec(sales.total_amount).minus(costs.total)),
    };
    const owed = await charts.outstanding();
    const overdueCount = (await charts.openBills()).filter((b) => b.days_overdue > 0).length;
    outstanding = { total: owed.total, overdue: owed.overdue, overdue_count: overdueCount, customers: owed.customers };
  }
  return {
    date: day,
    today: await today(viewer),
    month: {
      start_date: start,
      end_date: day,
      milk_produced: produced.total,
      milk_given: given.total_litres,
      sales: money_?.sales ?? null,
      collected: money_?.collected ?? null,
      expenses: money_?.expenses ?? null,
      staff_paid: money_?.staff_paid ?? null,
      profit: money_?.profit ?? null,
    },
    outstanding,
    cows: await cowSummary(),
    staff: await employeeSummary(),
  };
}
