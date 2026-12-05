import { REPORTS, type AuthUser, type Report, type ReportKey, type ReportQuery } from "@milk/shared";
import { ApiError } from "../../kernel/ApiError.js";
import { hasPermission, type Permission } from "../../kernel/permissions.js";
import * as farm from "./farmReports.js";
import * as moneyReports from "./moneyReports.js";
import { assemble, periodFor, type ReportBuilder } from "./reportKit.js";
import * as team from "./teamReports.js";

const BUILDERS: Readonly<Record<ReportKey, ReportBuilder>> = {
  sales: moneyReports.sales,
  collections: moneyReports.collections,
  outstanding: moneyReports.outstanding,
  billing: moneyReports.billing,
  "customer-wise-sales": moneyReports.customerWiseSales,
  "customer-ledger": moneyReports.customerLedgerReport,
  "profit-loss": moneyReports.profitLoss,
  expenses: moneyReports.expenses,
  "daily-milk-production": farm.dailyMilkProduction,
  "cow-wise-production": farm.cowWiseProduction,
  "milk-stock": farm.milkStock,
  delivery: farm.delivery,
  "cow-health": farm.cowHealth,
  "feed-consumption": farm.feedConsumption,
  payroll: team.payroll,
  attendance: team.attendance,
  "employee-performance": team.employeePerformance,
};

/** Permissions that open a report: money reports need reports:financial, the rest either report permission. */
export function reportAccess(key: ReportKey): readonly Permission[] {
  return REPORTS[key].access === "financial" ? ["reports:financial"] : ["reports:financial", "reports:operational"];
}

export async function runReport(key: ReportKey, query: ReportQuery, viewer: AuthUser): Promise<Report> {
  if (!reportAccess(key).some((permission) => hasPermission(viewer, permission))) throw ApiError.forbidden();
  const period = periodFor(key, query);
  return assemble(key, period, await BUILDERS[key]({ query, period, viewer }));
}
