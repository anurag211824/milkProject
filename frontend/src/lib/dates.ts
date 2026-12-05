// Calendar arithmetic on YYYY-MM-DD strings, always in UTC so time zones never shift a day.
function toUtc(iso: string): Date {
  const [year = 1970, month = 1, day = 1] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function fromUtc(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDaysIso(iso: string, days: number): string {
  const date = toUtc(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return fromUtc(date);
}

/** Monday = 0 ... Sunday = 6. */
export function weekdayMondayFirst(iso: string): number {
  return (toUtc(iso).getUTCDay() + 6) % 7;
}

export function dayOfMonth(iso: string): number {
  return toUtc(iso).getUTCDate();
}

const MONTH_SHORT = new Intl.DateTimeFormat("en-IN", { month: "short", timeZone: "UTC" });
const MONTH_LONG = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
const DAY_LONG = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function monthShort(iso: string): string {
  return MONTH_SHORT.format(toUtc(iso));
}

/** "November 2026" from "2026-11" or a full date. */
export function monthLong(isoOrMonth: string): string {
  return MONTH_LONG.format(toUtc(isoOrMonth.length === 7 ? `${isoOrMonth}-01` : isoOrMonth));
}

/** "Tue, 24 Nov 2026". */
export function dayLong(iso: string): string {
  return DAY_LONG.format(toUtc(iso));
}
