import { ApiError } from "../../kernel/ApiError.js";
import { addDays, daysInclusive, startOfMonth, todayInBusinessTz } from "../../kernel/dates.js";

const MAX_DAYS = 366;

function check(start: string, end: string): void {
  if (start > end) throw ApiError.unprocessable("The start date must be before the end date", [{ path: "startDate", message: "Pick an earlier date" }]);
  if (daysInclusive(start, end) > MAX_DAYS) throw ApiError.unprocessable("Choose one year or less", [{ path: "startDate", message: "Range too long" }]);
}

/** Chart range: default the last 30 days ending today. */
export function chartRange(startDate?: string, endDate?: string): { start: string; end: string } {
  const end = endDate ?? todayInBusinessTz();
  const start = startDate ?? addDays(end, -29);
  check(start, end);
  return { start, end };
}

/** Totals range: default this month up to today. */
export function monthToDate(startDate?: string, endDate?: string): { start: string; end: string } {
  const today = todayInBusinessTz();
  const end = endDate ?? today;
  const start = startDate ?? startOfMonth(end);
  check(start, end);
  return { start, end };
}
