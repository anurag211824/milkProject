import type { ReportCell, ReportFormat } from "@milk/shared";
import { monthLong } from "../../lib/dates";
import { formatDate, formatLitres, formatMoney, formatNumber } from "../../lib/format";

export const NUMERIC_FORMATS: readonly ReportFormat[] = ["money", "litres", "kg", "number", "percent"];

/** A report value in the words and units people read (the CSV keeps plain numbers). */
export function formatCell(value: ReportCell, format: ReportFormat): string {
  if (value === null || value === "") return "–";
  if (typeof value === "string") {
    if (format === "date") return formatDate(value);
    if (format === "month") return monthLong(value);
    return value;
  }
  switch (format) {
    case "money": return formatMoney(value);
    case "litres": return formatLitres(value);
    case "kg": return `${formatNumber(value)} kg`;
    case "percent": return `${formatNumber(value)}%`;
    default: return formatNumber(value);
  }
}
