import { exportQuerySchema, REPORT_KEYS, REPORTS, reportQuerySchema, type ReportKey } from "@milk/shared";
import { ok } from "../../kernel/ApiResponse.js";
import { defineRoute, type RouteDefinition } from "../../kernel/defineRoute.js";
import { reportAccess, runReport } from "./registry.js";
import { reportCsv } from "./reportCsv.js";
import { writeReportPdf } from "./reportPdf.js";

function reportRoute(key: ReportKey): RouteDefinition {
  return defineRoute("get", `/reports/${key}`, reportAccess(key))
    .describe(REPORTS[key].description)
    .query(reportQuerySchema)
    .handle(async ({ query, user }) => ok(REPORTS[key].title, await runReport(key, query, user)));
}

/** Every report shares one shape (summary, columns, rows), so one screen shows them all and export works for each. */
export const reportRoutes: RouteDefinition[] = [
  ...REPORT_KEYS.map(reportRoute),

  defineRoute("get", "/reports/export", ["reports:financial", "reports:operational"])
    .describe("Download any report as CSV (default) or PDF, with the same filters as the report")
    .query(exportQuerySchema)
    .handle(async ({ query, user, res }) => {
      const { report: key, format, ...filters } = query;
      const report = await runReport(key, filters, user);
      const filename = [key, report.start_date, report.end_date].filter(Boolean).join("_");
      if (format === "pdf") {
        writeReportPdf(report, res, filename);
        return;
      }
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}.csv"`);
      res.send(reportCsv(report));
    }),
];
