import type { Queryable } from "../query.js";

/** Small deterministic PRNG so the history is identical on every machine. */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const START = Date.UTC(2026, 5, 1); // 1 Jun 2026
const DAY = 86_400_000;
const day = (offset: number) => new Date(START + offset * DAY).toISOString().slice(0, 10);

interface CowPlan {
  id: number;
  morning: number;
  evening: number;
  /** Last day the cow gave milk (dry or sold after that). */
  lastMilkDay?: string;
  /** From this day on the cow is dry: 0 litres with the reason "Dry period". */
  dryFrom?: string;
  /** No records at all after this day (sold). */
  goneAfter?: string;
}

const COWS: readonly CowPlan[] = [
  { id: 1, morning: 8, evening: 6.8 },
  { id: 2, morning: 6.2, evening: 5.6 },
  { id: 3, morning: 10.5, evening: 9.2 },
  { id: 4, morning: 7.5, evening: 6.5, dryFrom: "2026-10-01" },
  { id: 5, morning: 5, evening: 4.4, goneAfter: "2026-08-14" },
];

/** The base seed already has 24-25 Nov; history covers 1 Jun - 23 Nov and 26-29 Nov. */
function skipDay(date: string): boolean {
  return date === "2026-11-24" || date === "2026-11-25";
}

type Row = [number, string, "morning" | "evening", string, string | null, number, string];

export function milkHistoryRows(): Row[] {
  const rows: Row[] = [];
  for (const cow of COWS) {
    const random = seededRandom(cow.id * 104_729);
    for (let offset = 0; day(offset) <= "2026-11-29"; offset += 1) {
      const date = day(offset);
      if (skipDay(date) || (cow.goneAfter && date > cow.goneAfter)) continue;
      for (const session of ["morning", "evening"] as const) {
        const roll = random();
        const recorder = random() < 0.1 ? 2 : 5;
        const at = `${date}T${session === "morning" ? "05:45" : "17:45"}:00+05:30`;
        if (cow.dryFrom && date >= cow.dryFrom) {
          rows.push([cow.id, date, session, "0.0", "Dry period", recorder, at]);
          continue;
        }
        if (roll < 0.015) {
          rows.push([cow.id, date, session, "0.0", "Not milked: cow unwell", recorder, at]);
          continue;
        }
        // Gentle seasonal decline before going dry, a dip while Lakshmi was sick, and daily noise.
        const decline = cow.dryFrom ? 1 - 0.25 * (offset / 122) : 1 - 0.04 * (offset / 182);
        const sickDip = cow.id === 2 && date >= "2026-11-20" && date <= "2026-11-23" ? 0.75 : 1;
        const base = session === "morning" ? cow.morning : cow.evening;
        const litres = base * decline * sickDip * (0.93 + random() * 0.14);
        rows.push([cow.id, date, session, (Math.round(litres * 10) / 10).toFixed(1), null, recorder, at]);
      }
    }
  }
  return rows;
}

/** Adds the six-month milk history. Safe to run again: existing cow/date/session rows are skipped. */
export async function seedMilkHistory(db: Queryable): Promise<number> {
  const rows = milkHistoryRows();
  let inserted = 0;
  for (let start = 0; start < rows.length; start += 500) {
    const batch = rows.slice(start, start + 500);
    const placeholders = batch.map((_, i) => `($${i * 7 + 1}, $${i * 7 + 2}, $${i * 7 + 3}, $${i * 7 + 4}, $${i * 7 + 5}, $${i * 7 + 6}, $${i * 7 + 7})`);
    const result = await db.query(
      `INSERT INTO daily_milk_records (cow_id, record_date, session, quantity_liters, no_milk_reason, recorded_by, recorded_at)
       VALUES ${placeholders.join(", ")} ON CONFLICT (cow_id, record_date, session) DO NOTHING`,
      batch.flat(),
    );
    inserted += result.rowCount ?? 0;
  }
  return inserted;
}
