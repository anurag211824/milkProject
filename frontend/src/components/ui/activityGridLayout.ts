import { addDaysIso, dayOfMonth, monthShort, weekdayMondayFirst } from "../../lib/dates";

export type HeatLevel = 0 | 1 | 2 | 3 | 4;
export type HeatTone = "bad" | "info" | "warn";

export interface ActivityCell {
  level: HeatLevel;
  tone?: HeatTone | undefined;
  /** What the day means, e.g. "Present" or "2.5 L (morning 1.5 L, evening 1 L)". */
  label: string;
}

export interface GridLayout {
  /** Columns of 7 days (Monday first); null where a day is outside the range. */
  weeks: (string | null)[][];
  months: { column: number; label: string }[];
}

/** Lays out start..end as GitHub-style week columns with month labels above. */
export function layoutWeeks(start: string, end: string): GridLayout {
  const weeks: (string | null)[][] = [];
  const months: { column: number; label: string }[] = [];
  let weekStart = addDaysIso(start, -weekdayMondayFirst(start));
  while (weekStart <= end) {
    const week: (string | null)[] = [];
    for (let day = 0; day < 7; day += 1) {
      const date = addDaysIso(weekStart, day);
      week.push(date >= start && date <= end ? date : null);
    }
    const column = weeks.length;
    const firstOfMonth = week.find((date) => date !== null && dayOfMonth(date) === 1);
    const labelDate = firstOfMonth ?? (column === 0 ? start : undefined);
    const last = months.at(-1);
    if (labelDate && (!last || column - last.column >= 3)) months.push({ column, label: monthShort(labelDate) });
    weeks.push(week);
    weekStart = addDaysIso(weekStart, 7);
  }
  return { weeks, months };
}

/** Maps a value to levels 1-4 against the largest value (0 stays empty). */
export function levelFor(value: number, max: number): HeatLevel {
  if (value <= 0 || max <= 0) return 0;
  const ratio = value / max;
  if (ratio > 0.75) return 4;
  if (ratio > 0.5) return 3;
  if (ratio > 0.25) return 2;
  return 1;
}
