import { env } from "../config/env.js";

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function parts(date: string): [number, number, number] {
  const match = DATE_PATTERN.exec(date);
  if (!match) throw new Error(`Not a YYYY-MM-DD date: ${date}`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function format(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Today's calendar date in the business time zone (BUSINESS_TZ), as YYYY-MM-DD. */
export function todayInBusinessTz(now: Date = new Date(), timeZone: string = env.BUSINESS_TZ): string {
  const values = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" })
    .formatToParts(now)
    .reduce<Record<string, string>>((acc, part) => ({ ...acc, [part.type]: part.value }), {});
  return `${values.year ?? ""}-${values.month ?? ""}-${values.day ?? ""}`;
}

/** Current hour (0-23) in the business time zone. */
export function hourInBusinessTz(now: Date = new Date(), timeZone: string = env.BUSINESS_TZ): number {
  const hour = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" }).format(now);
  return Number(hour);
}

/** Adds whole days to a YYYY-MM-DD date using calendar (UTC) arithmetic, never local time. */
export function addDays(date: string, days: number): string {
  const [year, month, day] = parts(date);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  return format(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, shifted.getUTCDate());
}

/** First day of the month containing date. */
export function startOfMonth(date: string): string {
  const [year, month] = parts(date);
  return format(year, month, 1);
}

/** Last day of the month containing date. */
export function endOfMonth(date: string): string {
  const [year, month] = parts(date);
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return format(year, month, last);
}

/** Inclusive number of days between two dates. */
export function daysInclusive(start: string, end: string): number {
  const [y1, m1, d1] = parts(start);
  const [y2, m2, d2] = parts(end);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000) + 1;
}

/** Every date from start to end inclusive. */
export function eachDate(start: string, end: string): string[] {
  const count = daysInclusive(start, end);
  return Array.from({ length: Math.max(0, count) }, (_, index) => addDays(start, index));
}
