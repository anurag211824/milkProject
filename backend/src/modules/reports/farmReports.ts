import type { CowStatus, HealthStatus, Session } from "@milk/shared";
import { query } from "../../db/query.js";
import { eachDate, todayInBusinessTz } from "../../kernel/dates.js";
import { dec, litres, money } from "../../kernel/money.js";
import { recordedBetween, stockBetween } from "../daily-stock/stock.repository.js";
import { ranking } from "../milk-records/milkReports.service.js";
import { col, SESSION_LABEL, stat, type ReportBuilder } from "./reportKit.js";

const COW_STATUS: Readonly<Record<CowStatus, string>> = { active: "Giving milk", dry: "Dry", sold: "Sold", dead: "Dead" };
const HEALTH_STATUS: Readonly<Record<HealthStatus, string>> = { healthy: "Healthy", sick: "Sick", under_treatment: "Under treatment", recovered: "Recovered" };

export const dailyMilkProduction: ReportBuilder = async ({ period }) => {
  const rows = await query<{ day: string; morning: string; evening: string; cows: number }>(
    `SELECT record_date::text AS day,
       COALESCE(sum(quantity_liters) FILTER (WHERE session = 'morning'), 0) AS morning,
       COALESCE(sum(quantity_liters) FILTER (WHERE session = 'evening'), 0) AS evening,
       count(DISTINCT cow_id) FILTER (WHERE quantity_liters > 0)::int AS cows
     FROM daily_milk_records WHERE record_date BETWEEN $1 AND $2 GROUP BY record_date`,
    [period.start, period.end],
  );
  const found = new Map(rows.map((r) => [r.day, r]));
  const days = eachDate(period.start, period.end).map((date) => {
    const row = found.get(date);
    const morning = dec(row?.morning ?? "0");
    const evening = dec(row?.evening ?? "0");
    return { date, morning: litres(morning), evening: litres(evening), litres: litres(morning.plus(evening)), cows: row?.cows ?? 0 };
  });
  const total = days.reduce((t, d) => t.plus(d.litres), dec(0));
  const recorded = days.filter((d) => d.litres > 0);
  return {
    basis: "Litres from each cow's milk records, by milking date. The average counts only days with milk recorded.",
    summary: [
      stat("Total milk", litres(total), "litres"),
      stat("Average a day", recorded.length === 0 ? 0 : litres(total.div(recorded.length)), "litres"),
      stat("Best day", Math.max(0, ...recorded.map((d) => d.litres)), "litres"),
      stat("Days recorded", recorded.length, "number"),
    ],
    columns: [col("date", "Date", "date"), col("morning", "Morning", "litres"), col("evening", "Evening", "litres"), col("litres", "Total", "litres"), col("cows", "Cows milked", "number")],
    rows: days,
  };
};

export const cowWiseProduction: ReportBuilder = async ({ period }) => {
  const ranked = await ranking(period.start, period.end);
  const best = await query<{ cow_id: number; day: string; litres: string }>(
    `SELECT DISTINCT ON (cow_id) cow_id, record_date::text AS day, sum(quantity_liters) AS litres
     FROM daily_milk_records WHERE record_date BETWEEN $1 AND $2 GROUP BY cow_id, record_date ORDER BY cow_id, sum(quantity_liters) DESC, record_date`,
    [period.start, period.end],
  );
  const bestOf = new Map(best.map((b) => [b.cow_id, b]));
  return {
    basis: "Litres from milk records in the period. Sold and dead cows are shown for the days they were milked.",
    summary: [stat("Total milk", litres(ranked.cows.reduce((t, c) => t.plus(c.litres), dec(0))), "litres"), stat("Cows milked", ranked.cows.length, "number")],
    columns: [
      col("rank", "Rank", "number"), col("cow_name", "Cow", "text", { to: "cows", id_key: "cow_id" }), col("status", "Now", "text"),
      col("litres", "Total", "litres"), col("days", "Days", "number"), col("average", "Average a day", "litres"),
      col("best_litres", "Best day", "litres"), col("best_date", "On", "date"),
    ],
    rows: ranked.cows.map((cow) => ({
      rank: cow.rank, cow_id: cow.cow_id, cow_name: cow.cow_name, status: COW_STATUS[cow.status], litres: cow.litres, days: cow.recorded_days,
      average: cow.average_per_day, best_litres: litres(bestOf.get(cow.cow_id)?.litres ?? "0"), best_date: bestOf.get(cow.cow_id)?.day ?? null,
    })),
  };
};

export const milkStock: ReportBuilder = async ({ period }) => {
  const saved = await stockBetween(period.start, period.end);
  const recorded = await recordedBetween(period.start, period.end);
  const sessions: Session[] = ["morning", "evening"];
  const rows = eachDate(period.start, period.end).flatMap((date) =>
    sessions.flatMap((session) => {
      const stock = saved.find((s) => s.stock_date === date && s.session === session);
      const source = recorded.find((r) => r.day === date && r.session === session);
      if (!stock && !source) return [];
      const produced = dec(stock?.milk_produced ?? "0");
      const sold = dec(stock?.milk_sold ?? "0");
      const wasted = dec(stock?.milk_wasted ?? "0");
      const matches = stock && source && dec(stock.milk_produced).eq(source.produced) && dec(stock.milk_sold).eq(source.sold);
      return [{
        date, session: SESSION_LABEL[session],
        produced: stock ? litres(produced) : null, sold: stock ? litres(sold) : null, wasted: stock ? litres(wasted) : null,
        left_over: stock ? litres(produced.minus(sold).minus(wasted)) : null,
        recorded_produced: litres(source?.produced ?? "0"), recorded_sold: litres(source?.sold ?? "0"),
        check: !stock ? "Not saved" : matches || !source ? "OK" : "Check figures",
      }];
    }),
  );
  const total = (key: "produced" | "sold" | "wasted" | "left_over") => litres(rows.reduce((t, r) => t.plus(r[key] ?? 0), dec(0)));
  return {
    basis: "Saved stock per session next to what milk records (produced) and the daily register (given) say. 'Check figures' means they differ.",
    summary: [
      stat("Produced", total("produced"), "litres"), stat("Given", total("sold"), "litres"), stat("Wasted", total("wasted"), "litres"),
      stat("Left over", total("left_over"), "litres"), stat("Sessions not saved", rows.filter((r) => r.check === "Not saved").length, "number"),
    ],
    columns: [
      col("date", "Date", "date"), col("session", "Session", "text"), col("produced", "Produced", "litres"), col("sold", "Given", "litres"),
      col("wasted", "Wasted", "litres"), col("left_over", "Left over", "litres"), col("recorded_produced", "Milk records", "litres"),
      col("recorded_sold", "Register", "litres"), col("check", "Check", "text"),
    ],
    rows,
  };
};

export const delivery: ReportBuilder = async ({ period }) => {
  const today = todayInBusinessTz();
  const rows = await query<{ day: string; home: number; home_done: number; home_litres: string; pickup: number; pickup_done: number }>(
    `SELECT entry_date::text AS day,
       count(*) FILTER (WHERE fulfillment_mode = 'home_delivery')::int AS home,
       count(*) FILTER (WHERE fulfillment_mode = 'home_delivery' AND delivered_at IS NOT NULL)::int AS home_done,
       COALESCE(sum(milk_quantity) FILTER (WHERE fulfillment_mode = 'home_delivery' AND delivered_at IS NOT NULL), 0) AS home_litres,
       count(*) FILTER (WHERE fulfillment_mode = 'pickup')::int AS pickup,
       count(*) FILTER (WHERE fulfillment_mode = 'pickup' AND pickup_confirmed_at IS NOT NULL)::int AS pickup_done
     FROM daily_entries WHERE entry_date BETWEEN $1 AND $2 AND status = 'present' GROUP BY entry_date ORDER BY entry_date`,
    [period.start, period.end],
  );
  const data = rows.map((r) => ({
    date: r.day, home: r.home, home_done: r.home_done, not_done: r.home - r.home_done, home_litres: litres(r.home_litres),
    pickup: r.pickup, pickup_done: r.pickup_done, note: r.day === today && r.home > r.home_done ? "Today, still going" : null,
  }));
  const home = data.reduce((n, r) => n + r.home, 0);
  const done = data.reduce((n, r) => n + r.home_done, 0);
  return {
    basis: "Present register entries by date. A home delivery counts as done when it was marked Delivered; a pickup when it was confirmed.",
    summary: [
      stat("Home deliveries", home, "number"), stat("Done", done, "number"), stat("Not marked done", home - done, "number"),
      stat("Done (%)", home === 0 ? 0 : Math.round((done / home) * 1000) / 10, "percent"),
    ],
    columns: [
      col("date", "Date", "date"), col("home", "Home deliveries", "number"), col("home_done", "Done", "number"), col("not_done", "Not done", "number"),
      col("home_litres", "Litres delivered", "litres"), col("pickup", "Pickups", "number"), col("pickup_done", "Picked up", "number"), col("note", "Note", "text"),
    ],
    rows: data,
  };
};

export const cowHealth: ReportBuilder = async ({ period }) => {
  const rows = await query<{
    id: number; checked_on: string; cow_id: number; cow_name: string; health_status: HealthStatus; problem: string | null;
    treatment: string | null; vet_name: string | null; cost: string | null; next_checkup: string | null;
  }>(
    `SELECT h.id, h.checked_on, h.cow_id, c.name AS cow_name, h.health_status, h.problem, h.treatment, v.name AS vet_name, h.cost, h.next_checkup
     FROM cow_health_records h JOIN cows c ON c.id = h.cow_id LEFT JOIN employees v ON v.id = h.vet_id
     WHERE h.checked_on BETWEEN $1 AND $2 ORDER BY h.checked_on, c.name`,
    [period.start, period.end],
  );
  return {
    basis: "Every health check in the period. Costs are as written on the check; money paid is recorded in Expenses.",
    summary: [
      stat("Checks", rows.length, "number"),
      stat("Cows checked", new Set(rows.map((r) => r.cow_id)).size, "number"),
      stat("Sick or treated", rows.filter((r) => r.health_status === "sick" || r.health_status === "under_treatment").length, "number"),
      stat("Treatment cost", money(rows.reduce((t, r) => t.plus(r.cost ?? "0"), dec(0))), "money"),
    ],
    columns: [
      col("date", "Date", "date"), col("cow_name", "Cow", "text", { to: "cows", id_key: "cow_id" }), col("status", "Status", "text"),
      col("problem", "Problem", "text"), col("treatment", "Treatment", "text"), col("vet", "Vet", "text"), col("cost", "Cost", "money"),
      col("next_checkup", "Next checkup", "date"),
    ],
    rows: rows.map((r) => ({
      date: r.checked_on, cow_id: r.cow_id, cow_name: r.cow_name, status: HEALTH_STATUS[r.health_status], problem: r.problem,
      treatment: r.treatment, vet: r.vet_name, cost: r.cost === null ? null : money(r.cost), next_checkup: r.next_checkup,
    })),
  };
};

export const feedConsumption: ReportBuilder = async ({ period }) => {
  const rows = await query<{ feed_type: string; cow_id: number | null; cow_name: string | null; kg: string; cost: string; days: number; records: number }>(
    `SELECT f.feed_type, f.cow_id, c.name AS cow_name, sum(f.quantity_kg) AS kg, COALESCE(sum(f.cost), 0) AS cost,
       count(DISTINCT f.feed_date)::int AS days, count(*)::int AS records
     FROM cow_feed_records f LEFT JOIN cows c ON c.id = f.cow_id
     WHERE f.feed_date BETWEEN $1 AND $2 GROUP BY f.feed_type, f.cow_id, c.name ORDER BY f.feed_type, c.name NULLS FIRST`,
    [period.start, period.end],
  );
  const kg = rows.reduce((t, r) => t.plus(r.kg), dec(0));
  return {
    basis: "Feed records by type and cow ('Whole herd' when no cow was chosen). Costs are as written on feed records; money paid is in Expenses.",
    summary: [
      stat("Feed given", money(kg), "kg"),
      stat("Feed cost", money(rows.reduce((t, r) => t.plus(r.cost), dec(0))), "money"),
      stat("Feed types", new Set(rows.map((r) => r.feed_type)).size, "number"),
    ],
    columns: [
      col("feed_type", "Feed", "text"), col("cow_name", "For", "text", { to: "cows", id_key: "cow_id" }), col("kg", "Quantity", "kg"),
      col("days", "Days", "number"), col("per_day", "Kg a day", "kg"), col("cost", "Cost", "money"),
    ],
    rows: rows.map((r) => ({
      feed_type: r.feed_type, cow_id: r.cow_id, cow_name: r.cow_name ?? "Whole herd", kg: money(r.kg), days: r.days,
      per_day: r.days === 0 ? 0 : money(dec(r.kg).div(r.days)), cost: money(r.cost),
    })),
  };
};
