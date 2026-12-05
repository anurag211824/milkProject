import { z } from "zod";
import { dateSchema, idSchema } from "./common.js";

export const REPORT_KEYS = [
  "sales", "collections", "outstanding", "billing", "customer-wise-sales", "customer-ledger", "profit-loss", "expenses",
  "daily-milk-production", "cow-wise-production", "milk-stock", "delivery", "cow-health", "feed-consumption",
  "payroll", "attendance", "employee-performance",
] as const;
export type ReportKey = (typeof REPORT_KEYS)[number];

export type ReportGroup = "money" | "farm" | "team";
/** financial: reports:financial only. any: reports:financial or reports:operational. */
export type ReportAccess = "financial" | "any";
/** range: start and end date (default this month to today). month: one calendar month. none: as of today. */
export type ReportPeriod = "range" | "month" | "none";

export interface ReportInfo {
  title: string;
  description: string;
  group: ReportGroup;
  access: ReportAccess;
  period: ReportPeriod;
  needsCustomer?: boolean;
}

/** Every report with the words shown in the app, who may see it and which filters it takes. */
export const REPORTS: Readonly<Record<ReportKey, ReportInfo>> = {
  sales: { title: "Sales", description: "Milk given to customers and its value, day by day", group: "money", access: "financial", period: "range" },
  collections: { title: "Money received", description: "Cash, UPI and bank received, day by day", group: "money", access: "financial", period: "range" },
  outstanding: { title: "Money to collect", description: "Every customer who owes money, oldest first", group: "money", access: "financial", period: "none" },
  billing: { title: "Bills made", description: "Bills generated in the period and how much is paid", group: "money", access: "financial", period: "range" },
  "customer-wise-sales": { title: "Sales by customer", description: "Litres and value per customer", group: "money", access: "financial", period: "range" },
  "customer-ledger": { title: "Customer account", description: "One customer's bills, payments and balance", group: "money", access: "financial", period: "range", needsCustomer: true },
  "profit-loss": { title: "Profit and loss", description: "Milk sales minus expenses and staff pay, month by month", group: "money", access: "financial", period: "range" },
  expenses: { title: "Expenses", description: "Every expense with totals by category", group: "money", access: "financial", period: "range" },
  "daily-milk-production": { title: "Milk produced", description: "Morning and evening litres, day by day", group: "farm", access: "any", period: "range" },
  "cow-wise-production": { title: "Milk by cow", description: "Each cow's litres, average and best day", group: "farm", access: "any", period: "range" },
  "milk-stock": { title: "Milk stock", description: "Produced, given, wasted and left over per session", group: "farm", access: "any", period: "range" },
  delivery: { title: "Deliveries", description: "Home deliveries and pickups done or missed, day by day", group: "farm", access: "any", period: "range" },
  "cow-health": { title: "Cow health", description: "Every check, problem, treatment and cost", group: "farm", access: "any", period: "range" },
  "feed-consumption": { title: "Feed used", description: "Feed by type and by cow, with cost", group: "farm", access: "any", period: "range" },
  payroll: { title: "Payroll", description: "Salary earned, paid, advances and still to pay", group: "team", access: "financial", period: "month" },
  attendance: { title: "Attendance", description: "Days present, half, leave and absent per person", group: "team", access: "any", period: "month" },
  "employee-performance": { title: "Staff work", description: "Attendance, deliveries, milkings and money collected per person", group: "team", access: "any", period: "range" },
};

const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use YYYY-MM");

export const reportKeyParamsSchema = z.object({ report: z.enum(REPORT_KEYS) }).strict();

/** One query shape for every report; each report uses only the filters it needs. */
export const reportQuerySchema = z
  .object({
    startDate: dateSchema.optional(),
    endDate: dateSchema.optional(),
    month: monthSchema.optional(),
    customer_id: idSchema.optional(),
  })
  .strict();
export type ReportQuery = z.infer<typeof reportQuerySchema>;

export const exportQuerySchema = reportQuerySchema.extend({
  report: z.enum(REPORT_KEYS),
  format: z.enum(["csv", "pdf"]).default("csv"),
});
export type ExportQuery = z.infer<typeof exportQuerySchema>;

export const REPORT_FORMATS = ["money", "litres", "kg", "number", "percent", "text", "date", "month"] as const;
export type ReportFormat = (typeof REPORT_FORMATS)[number];

export const reportColumnSchema = z.object({
  key: z.string(),
  label: z.string(),
  format: z.enum(REPORT_FORMATS),
  /** Makes the cell a link to a profile: the id is read from `id_key` in the same row. */
  link: z.object({ to: z.enum(["customers", "cows", "staff", "bills"]), id_key: z.string() }).optional(),
});
export type ReportColumn = z.infer<typeof reportColumnSchema>;

export const reportCellSchema = z.union([z.string(), z.number(), z.null()]);
export type ReportCell = z.infer<typeof reportCellSchema>;

export const reportSchema = z.object({
  report: z.enum(REPORT_KEYS),
  title: z.string(),
  /** Customer name, month name and similar, shown under the title. */
  subtitle: z.string().nullable(),
  start_date: z.string().nullable(),
  end_date: z.string().nullable(),
  basis: z.string(),
  summary: z.array(z.object({ label: z.string(), value: z.number(), format: z.enum(REPORT_FORMATS) })),
  columns: z.array(reportColumnSchema),
  rows: z.array(z.record(z.string(), reportCellSchema)),
});
export type Report = z.infer<typeof reportSchema>;
