import type { Reconciliation, Session, StockDay, StockMonthly } from "@milk/shared";
import { ApiError } from "../../kernel/ApiError.js";
import { addDays, daysInclusive, eachDate, endOfMonth, startOfMonth, todayInBusinessTz } from "../../kernel/dates.js";
import { dec, litres } from "../../kernel/money.js";
import * as repo from "./stock.repository.js";

const SESSIONS: Session[] = ["morning", "evening"];

/** A day's stock for both sessions, next to what the milk records and daily entries say. */
export async function daily(date?: string): Promise<StockDay> {
  const day = date ?? todayInBusinessTz();
  const stock = await repo.stockBetween(day, day);
  const recorded = await repo.recordedBetween(day, day);
  const part = (session: Session) => {
    const row = stock.find((s) => s.session === session);
    const source = recorded.find((r) => r.session === session);
    return {
      stock: row ? repo.toStock(row) : null,
      recorded: { produced: litres(source?.produced ?? "0"), sold: litres(source?.sold ?? "0") },
    };
  };
  return { date: day, morning: part("morning"), evening: part("evening") };
}

/** A month of saved stock, day by day. */
export async function monthly(month?: string): Promise<StockMonthly> {
  const first = month ? `${month}-01` : startOfMonth(todayInBusinessTz());
  const rows = await repo.stockBetween(first, endOfMonth(first));
  const days = [...new Set(rows.map((r) => r.stock_date))].map((date) => {
    const of = rows.filter((r) => r.stock_date === date);
    const sum = (key: "milk_produced" | "milk_sold" | "milk_wasted") => of.reduce((t, r) => t.plus(r[key]), dec(0));
    const produced = sum("milk_produced");
    const sold = sum("milk_sold");
    const wasted = sum("milk_wasted");
    return { date, produced: litres(produced), sold: litres(sold), wasted: litres(wasted), remaining: litres(produced.minus(sold).minus(wasted)) };
  });
  const total = (key: "produced" | "sold" | "wasted" | "remaining") => litres(days.reduce((t, d) => t.plus(d[key]), dec(0)));
  return { month: first.slice(0, 7), produced: total("produced"), sold: total("sold"), wasted: total("wasted"), remaining: total("remaining"), days };
}

/**
 * Compares each saved session with the source records. Expected remaining = produced - sold - wasted.
 * Differences are flagged for someone to look at; nothing is ever overwritten here.
 */
export async function reconciliation(startDate?: string, endDate?: string): Promise<Reconciliation> {
  const end = endDate ?? todayInBusinessTz();
  const start = startDate ?? addDays(end, -6);
  if (start > end || daysInclusive(start, end) > 92) {
    throw ApiError.unprocessable("Choose up to three months", [{ path: "startDate", message: "Choose up to three months" }]);
  }
  const stock = await repo.stockBetween(start, end);
  const recorded = await repo.recordedBetween(start, end);
  const rows: Reconciliation["rows"] = [];
  for (const date of eachDate(start, end)) {
    for (const session of SESSIONS) {
      const saved = stock.find((s) => s.stock_date === date && s.session === session);
      const source = recorded.find((r) => r.day === date && r.session === session);
      const produced = dec(source?.produced ?? "0");
      const sold = dec(source?.sold ?? "0");
      if (!saved && produced.isZero() && sold.isZero()) continue;
      const issues: Reconciliation["rows"][number]["issues"] = [];
      let expected: number | null = null;
      if (!saved) issues.push("no_stock_row");
      else {
        if (!dec(saved.milk_produced).equals(produced)) issues.push("produced_differs");
        if (!dec(saved.milk_sold).equals(sold)) issues.push("sold_differs");
        const remaining = dec(saved.milk_produced).minus(saved.milk_sold).minus(saved.milk_wasted);
        if (remaining.isNegative()) issues.push("negative_remaining");
        expected = litres(remaining);
      }
      rows.push({
        date,
        session,
        stock_id: saved?.id ?? null,
        stored: saved ? { produced: litres(saved.milk_produced), sold: litres(saved.milk_sold), wasted: litres(saved.milk_wasted) } : null,
        recorded: { produced: litres(produced), sold: litres(sold) },
        expected_remaining: expected,
        issues,
      });
    }
  }
  return {
    start_date: start,
    end_date: end,
    basis: "Produced comes from cows' milk records, sold from present daily entries. Remaining = produced - sold - wasted (milk sent elsewhere, for example to a collection centre).",
    rows,
    problem_count: rows.filter((row) => row.issues.length > 0).length,
  };
}
