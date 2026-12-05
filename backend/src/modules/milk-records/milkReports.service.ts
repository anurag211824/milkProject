import type { CowRanking, CowStatus, DailyMilkSummary, MonthlyMilkSummary, Session } from "@milk/shared";
import { query, queryOne } from "../../db/query.js";
import { ApiError } from "../../kernel/ApiError.js";
import { endOfMonth, startOfMonth, todayInBusinessTz } from "../../kernel/dates.js";
import { dec, litres } from "../../kernel/money.js";

/** One day's milking: litres, cows milked and no-milk sessions per session. */
export async function dailySummary(date?: string): Promise<DailyMilkSummary> {
  const day = date ?? todayInBusinessTz();
  const rows = await query<{ session: Session; litres: string; cows: number; no_milk: number }>(
    `SELECT session, COALESCE(sum(quantity_liters), 0) AS litres, count(*) FILTER (WHERE quantity_liters > 0)::int AS cows,
       count(*) FILTER (WHERE quantity_liters = 0)::int AS no_milk
     FROM daily_milk_records WHERE record_date = $1 GROUP BY session`,
    [day],
  );
  const herd = await queryOne<{ count: number }>("SELECT count(*)::int AS count FROM cows WHERE status IN ('active', 'dry')");
  const pick = (session: Session) => {
    const row = rows.find((r) => r.session === session);
    return { litres: litres(row?.litres ?? "0"), cows: row?.cows ?? 0, no_milk: row?.no_milk ?? 0 };
  };
  const morning = pick("morning");
  const evening = pick("evening");
  return { date: day, morning, evening, total_litres: litres(dec(morning.litres).plus(evening.litres)), cows_in_herd: herd?.count ?? 0 };
}

/** A month's production day by day. */
export async function monthlySummary(month?: string): Promise<MonthlyMilkSummary> {
  const first = month ? `${month}-01` : startOfMonth(todayInBusinessTz());
  const rows = await query<{ day: string; morning: string; evening: string }>(
    `SELECT record_date::text AS day,
       COALESCE(sum(quantity_liters) FILTER (WHERE session = 'morning'), 0) AS morning,
       COALESCE(sum(quantity_liters) FILTER (WHERE session = 'evening'), 0) AS evening
     FROM daily_milk_records WHERE record_date BETWEEN $1 AND $2 GROUP BY record_date ORDER BY record_date`,
    [first, endOfMonth(first)],
  );
  const days = rows.map((row) => ({ date: row.day, morning: litres(row.morning), evening: litres(row.evening), litres: litres(dec(row.morning).plus(row.evening)) }));
  const total = days.reduce((t, d) => t.plus(d.litres), dec(0));
  return { month: first.slice(0, 7), total_litres: litres(total), average_per_day: days.length === 0 ? 0 : litres(total.div(days.length)), days };
}

/** Cows ranked by litres in a period (default this month). Sold and dead cows stay in history. */
export async function ranking(startDate?: string, endDate?: string): Promise<CowRanking> {
  const today = todayInBusinessTz();
  const start = startDate ?? startOfMonth(today);
  const end = endDate ?? today;
  if (start > end) throw ApiError.unprocessable("The start date must be before the end date", [{ path: "startDate", message: "Pick an earlier date" }]);
  const rows = await query<{ cow_id: number; cow_name: string; status: CowStatus; litres: string; days: number }>(
    `SELECT c.id AS cow_id, c.name AS cow_name, c.status, COALESCE(sum(m.quantity_liters), 0) AS litres,
       count(DISTINCT m.record_date)::int AS days
     FROM cows c JOIN daily_milk_records m ON m.cow_id = c.id AND m.record_date BETWEEN $1 AND $2
     GROUP BY c.id ORDER BY sum(m.quantity_liters) DESC, c.name`,
    [start, end],
  );
  return {
    start_date: start,
    end_date: end,
    cows: rows.map((row, index) => ({
      rank: index + 1,
      cow_id: row.cow_id,
      cow_name: row.cow_name,
      status: row.status,
      litres: litres(row.litres),
      recorded_days: row.days,
      average_per_day: row.days === 0 ? 0 : litres(dec(row.litres).div(row.days)),
    })),
  };
}
