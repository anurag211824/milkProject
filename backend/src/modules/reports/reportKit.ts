import { REPORTS, type AuthUser, type Report, type ReportCell, type ReportColumn, type ReportFormat, type ReportKey, type ReportQuery } from "@milk/shared";
import { endOfMonth, startOfMonth, todayInBusinessTz } from "../../kernel/dates.js";
import { monthToDate } from "../dashboard/dashboardRange.js";

export interface Period {
  start: string;
  end: string;
  /** YYYY-MM for month reports. */
  month: string | null;
}

export type ReportRow = Record<string, ReportCell>;

export interface ReportContext {
  query: ReportQuery;
  period: Period;
  viewer: AuthUser;
}

export type ReportBuilder = (context: ReportContext) => Promise<ReportBody>;

/** What a report module returns; the title and period are added from the catalogue. */
export interface ReportBody {
  subtitle?: string | null;
  basis: string;
  summary: Report["summary"];
  columns: ReportColumn[];
  rows: ReportRow[];
}

/**
 * range: startDate/endDate (default this month to today; ?month= picks a whole month).
 * month: one calendar month (default this month). none: as of today.
 */
export function periodFor(key: ReportKey, q: ReportQuery): Period {
  const today = todayInBusinessTz();
  const kind = REPORTS[key].period;
  if (kind === "none") return { start: today, end: today, month: null };
  if (kind === "month" || (q.month && !q.startDate && !q.endDate)) {
    const first = q.month ? `${q.month}-01` : startOfMonth(today);
    return { start: first, end: endOfMonth(first), month: first.slice(0, 7) };
  }
  const range = monthToDate(q.startDate, q.endDate);
  return { start: range.start, end: range.end, month: null };
}

export function col(key: string, label: string, format: ReportFormat, link?: ReportColumn["link"]): ReportColumn {
  return link ? { key, label, format, link } : { key, label, format };
}

export function stat(label: string, value: number, format: ReportFormat): Report["summary"][number] {
  return { label, value, format };
}

export function assemble(key: ReportKey, period: Period, body: ReportBody): Report {
  const kind = REPORTS[key].period;
  return {
    report: key,
    title: REPORTS[key].title,
    subtitle: body.subtitle ?? null,
    start_date: kind === "none" ? null : period.start,
    end_date: period.end,
    basis: body.basis,
    summary: body.summary,
    columns: body.columns,
    rows: body.rows,
  };
}

export const SESSION_LABEL = { morning: "Morning", evening: "Evening" } as const;
export const MODE_LABEL = { cash: "Cash", upi: "UPI", bank: "Bank" } as const;
