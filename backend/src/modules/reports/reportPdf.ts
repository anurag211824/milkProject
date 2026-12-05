import type { Report, ReportCell, ReportFormat } from "@milk/shared";
import type { Response } from "express";
import PDFDocument from "pdfkit";
import { env } from "../../config/env.js";
import { formatDay } from "../../kernel/format.js";

const NUMBER = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 });
const MONEY = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const MONTH = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });

/** The built-in PDF fonts have no rupee sign, so money is written "Rs.". */
export function printable(value: ReportCell, format: ReportFormat): string {
  if (value === null) return "-";
  if (typeof value === "string") {
    if (format === "date") return formatDay(value);
    if (format === "month") return MONTH.format(new Date(`${value}-01T00:00:00Z`));
    return value;
  }
  switch (format) {
    case "money": return `Rs. ${MONEY.format(value)}`;
    case "litres": return `${NUMBER.format(value)} L`;
    case "kg": return `${NUMBER.format(value)} kg`;
    case "percent": return `${NUMBER.format(value)}%`;
    default: return NUMBER.format(value);
  }
}

const RIGHT: readonly ReportFormat[] = ["money", "litres", "kg", "number", "percent"];

/** Streams a report as an A4 PDF table (landscape when it has many columns). */
export function writeReportPdf(report: Report, res: Response, filename: string): void {
  const landscape = report.columns.length > 6;
  const doc = new PDFDocument({ size: "A4", layout: landscape ? "landscape" : "portrait", margin: 36, info: { Title: report.title, Author: env.BUSINESS_NAME } });
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}.pdf"`);
  doc.pipe(res);

  const left = doc.page.margins.left;
  const width = doc.page.width - left - doc.page.margins.right;
  doc.font("Helvetica-Bold").fontSize(16).text(env.BUSINESS_NAME);
  doc.font("Helvetica-Bold").fontSize(13).text(report.subtitle ? `${report.title}: ${report.subtitle}` : report.title);
  doc.font("Helvetica").fontSize(9).fillColor("#555555")
    .text(report.start_date ? `${formatDay(report.start_date)} to ${formatDay(report.end_date ?? report.start_date)}` : `As of ${formatDay(report.end_date ?? "")}`);
  doc.moveDown(0.5).fillColor("#000000");

  const summary = report.summary.map((s) => `${s.label}: ${printable(s.value, s.format)}`).join("     ");
  doc.font("Helvetica-Bold").fontSize(9).text(summary, { width });
  doc.moveDown(0.6);

  const colWidth = width / report.columns.length;
  const header = () => {
    const y = doc.y;
    doc.font("Helvetica-Bold").fontSize(8);
    report.columns.forEach((c, i) => doc.text(c.label, left + i * colWidth, y, { width: colWidth - 4, align: RIGHT.includes(c.format) ? "right" : "left" }));
    doc.moveTo(left, doc.y + 2).lineTo(left + width, doc.y + 2).strokeColor("#999999").stroke();
    doc.moveDown(0.4);
    doc.font("Helvetica").fontSize(8);
  };
  header();
  for (const row of report.rows) {
    if (doc.y > doc.page.height - doc.page.margins.bottom - 40) {
      doc.addPage();
      header();
    }
    const y = doc.y;
    let bottom = y;
    report.columns.forEach((c, i) => {
      doc.text(printable(row[c.key] ?? null, c.format), left + i * colWidth, y, { width: colWidth - 4, align: RIGHT.includes(c.format) ? "right" : "left" });
      bottom = Math.max(bottom, doc.y);
    });
    doc.y = bottom;
    doc.moveDown(0.15);
  }
  if (report.rows.length === 0) doc.text("Nothing in this period.", left);
  doc.moveDown().fontSize(8).fillColor("#555555").text(report.basis, left, doc.y, { width });
  doc.end();
}
