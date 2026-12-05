// Display formatting for India: INR money, "25 Nov 2026" dates, litres with up to 3 decimals.
export const BUSINESS_TZ = "Asia/Kolkata";

const moneyFormat = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const litreFormat = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 });
const numberFormat = new Intl.NumberFormat("en-IN");

export function formatMoney(value: number): string {
  return moneyFormat.format(value);
}

export function formatLitres(value: number): string {
  return `${litreFormat.format(value)} L`;
}

export function formatNumber(value: number): string {
  return numberFormat.format(value);
}

/** Formats a YYYY-MM-DD date as "25 Nov 2026" without time-zone drift. */
export function formatDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  if (!year || !month || !day) return isoDate;
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(year, month - 1, day)),
  );
}

/** "Monday, 30 November 2026" for headings. */
export function formatLongDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  if (!year || !month || !day) return isoDate;
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

/** Today's date in the business time zone, as YYYY-MM-DD. */
export function todayIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: BUSINESS_TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** Morning until 2 p.m. business time, evening after. Used to pre-select the session. */
export function currentSession(now: Date = new Date()): "morning" | "evening" {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: BUSINESS_TZ, hour: "2-digit", hourCycle: "h23" }).format(now));
  return hour < 14 ? "morning" : "evening";
}

/** "Amit, Priya and Rahul" or "Amit, Priya, Rahul and 4 more". */
export function formatNames(names: readonly string[], shown = 3): string {
  if (names.length <= 1) return names[0] ?? "";
  if (names.length <= shown) return `${names.slice(0, -1).join(", ")} and ${names.at(-1) ?? ""}`;
  return `${names.slice(0, shown).join(", ")} and ${names.length - shown} more`;
}
