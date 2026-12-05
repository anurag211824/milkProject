import { reportSchema, type Report, type ReportKey } from "@milk/shared";
import { queryOptions } from "@tanstack/react-query";
import { apiGet, http } from "../../../lib/axios";

export interface ReportParams {
  report: ReportKey;
  startDate?: string | undefined;
  endDate?: string | undefined;
  month?: string | undefined;
  customer_id?: number | undefined;
}

function filtersOf({ report: _report, ...filters }: ReportParams) {
  return Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== undefined));
}

export const fetchReport = (params: ReportParams): Promise<Report> =>
  apiGet(`/reports/${params.report}`, reportSchema, { params: filtersOf(params) });

/** Downloads the report file through the signed-in API client and hands it to the browser as a download. */
export async function downloadReport(params: ReportParams, format: "csv" | "pdf"): Promise<void> {
  const response = await http.get<unknown>("/reports/export", { params: { report: params.report, format, ...filtersOf(params) }, responseType: "blob" });
  if (!(response.data instanceof Blob)) throw new Error("The download did not arrive. Please try again.");
  const disposition = String(response.headers["content-disposition"] ?? "");
  const filename = /filename="([^"]+)"/.exec(disposition)?.[1] ?? `${params.report}.${format}`;
  const url = URL.createObjectURL(response.data);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const reportKeys = {
  all: ["reports"] as const,
  one: (params: ReportParams) => ["reports", params.report, params.startDate ?? "", params.endDate ?? "", params.month ?? "", params.customer_id ?? 0] as const,
};

export const reportQuery = (params: ReportParams) => queryOptions({ queryKey: reportKeys.one(params), queryFn: () => fetchReport(params) });
