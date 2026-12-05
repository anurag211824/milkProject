import type { Session } from "@milk/shared";
import { query, type Queryable } from "../../db/query.js";

export interface StockSlot {
  date: string;
  session: Session;
}

/**
 * Keeps a session's milk stock in step with its records: milked = the cows' milk records,
 * given to customers = present register entries. Wasted litres and the note are never touched.
 *
 * Runs inside the transaction that changed the records, so the stock is saved with them or not at all.
 * A transaction lock per date and session makes two people saving at once queue up; the totals are
 * read after the lock, so the second save counts the first one's records.
 * A row is created only when there is milk to show; an existing row is kept (at 0 if everything was removed).
 */
export async function syncStock(slots: readonly StockSlot[], db: Queryable): Promise<void> {
  const unique = new Map(slots.map((slot) => [`${slot.date}|${slot.session}`, slot]));
  // Same order everywhere, so two transactions never wait on each other in a circle.
  const ordered = [...unique.entries()].sort(([a], [b]) => a.localeCompare(b));
  for (const [key, slot] of ordered) {
    await query("SELECT pg_advisory_xact_lock(hashtext($1))", [`daily_stock:${key}`], db);
    await query(
      `WITH totals AS (
         SELECT
           (SELECT COALESCE(sum(quantity_liters), 0) FROM daily_milk_records WHERE record_date = $1::date AND session = $2::varchar) AS produced,
           (SELECT COALESCE(sum(milk_quantity), 0) FROM daily_entries WHERE entry_date = $1::date AND session = $2::varchar AND status = 'present') AS sold)
       INSERT INTO daily_stock (stock_date, session, milk_produced, milk_sold, milk_wasted)
       SELECT $1::date, $2::varchar, produced, sold, 0 FROM totals
       WHERE produced > 0 OR sold > 0 OR EXISTS (SELECT 1 FROM daily_stock WHERE stock_date = $1::date AND session = $2::varchar)
       ON CONFLICT (stock_date, session) DO UPDATE SET milk_produced = EXCLUDED.milk_produced, milk_sold = EXCLUDED.milk_sold`,
      [slot.date, slot.session],
      db,
    );
  }
}
