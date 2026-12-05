import type { Report, ReportCell } from "@milk/shared";

const BOM = String.fromCharCode(0xfeff);

/** Quotes a cell when needed and neutralises spreadsheet formulas (=, +, -, @ at the start of text). */
function cell(value: ReportCell): string {
  if (value === null) return "";
  if (typeof value === "number") return String(value);
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** CSV with a byte-order mark so Excel reads it as UTF-8. Numbers are plain (no currency signs), dates YYYY-MM-DD. */
export function reportCsv(report: Report): string {
  const lines = [
    [report.title, report.subtitle ?? ""].filter(Boolean).map(cell).join(","),
    cell(report.start_date ? `${report.start_date} to ${report.end_date ?? ""}` : `As of ${report.end_date ?? ""}`),
    "",
    report.columns.map((c) => cell(c.label)).join(","),
    ...report.rows.map((row) => report.columns.map((c) => cell(row[c.key] ?? null)).join(",")),
    "",
    ...report.summary.map((s) => `${cell(s.label)},${cell(s.value)}`),
    "",
    cell(report.basis),
  ];
  return `${BOM}${lines.join("\r\n")}\r\n`;
}
