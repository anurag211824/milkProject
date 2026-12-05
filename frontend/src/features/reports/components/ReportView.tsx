import { useSuspenseQuery } from "@tanstack/react-query";
import { FileSpreadsheet, FileText } from "lucide-react";
import { useState } from "react";
import { Button } from "../../../components/ui/Button";
import { StatStrip } from "../../../components/ui/StatStrip";
import { useToast } from "../../../components/ui/toastContext";
import { toApiError } from "../../../lib/apiError";
import { formatDate } from "../../../lib/format";
import { downloadReport, reportQuery, type ReportParams } from "../api/reports.api";
import { formatCell } from "../reportFormat";
import { ReportTable } from "./ReportTable";
import "./ReportView.css";

/** Totals on top, download buttons, the table, then how the numbers are worked out. */
export function ReportView({ params }: { params: ReportParams }) {
  const { data: report } = useSuspenseQuery(reportQuery(params));
  const [busy, setBusy] = useState<"csv" | "pdf" | null>(null);
  const toast = useToast();

  async function download(format: "csv" | "pdf") {
    setBusy(format);
    try {
      await downloadReport(params, format);
    } catch (error) {
      toast.error(toApiError(error).message);
    } finally {
      setBusy(null);
    }
  }

  const period = report.start_date
    ? report.start_date === report.end_date ? formatDate(report.start_date) : `${formatDate(report.start_date)} to ${formatDate(report.end_date ?? report.start_date)}`
    : `As of ${formatDate(report.end_date ?? "")}`;
  return (
    <div className="report-view">
      <div className="report-view__head">
        <p className="report-view__period">
          {report.subtitle && <strong>{report.subtitle} · </strong>}
          {period} · {report.rows.length} {report.rows.length === 1 ? "row" : "rows"}
        </p>
        <div className="report-view__downloads">
          <Button variant="secondary" icon={FileSpreadsheet} loading={busy === "csv"} onClick={() => void download("csv")}>Excel (CSV)</Button>
          <Button variant="secondary" icon={FileText} loading={busy === "pdf"} onClick={() => void download("pdf")}>PDF</Button>
        </div>
      </div>
      {report.summary.length > 0 && (
        <StatStrip label={`${report.title} totals`} stats={report.summary.map((s) => ({ label: s.label, value: formatCell(s.value, s.format) }))} />
      )}
      <ReportTable key={`${report.report}|${report.subtitle ?? ""}|${report.start_date ?? ""}|${report.end_date ?? ""}`} report={report} />
      <p className="report-view__basis">{report.basis}</p>
    </div>
  );
}
