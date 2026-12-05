import { z } from "zod";
import { EXPENSE_CATEGORIES, ROLES } from "../enums.js";
import { dateSchema } from "./common.js";

/** Charts on the dashboard default to the last 30 days ending today. */
export const dashboardRangeQuerySchema = z.object({ startDate: dateSchema.optional(), endDate: dateSchema.optional() }).strict();
export type DashboardRangeQuery = z.infer<typeof dashboardRangeQuerySchema>;

const sessionLitres = z.object({ morning: z.number(), evening: z.number(), total: z.number() });
const attendanceCounts = z.object({
  present: z.number().int(),
  half_day: z.number().int(),
  leave: z.number().int(),
  absent: z.number().int(),
  not_marked: z.number().int(),
});

export const DASHBOARD_ALERT_KINDS = ["register", "milking", "deliveries", "attendance", "health", "bills"] as const;

export const dashboardAlertSchema = z.object({
  kind: z.enum(DASHBOARD_ALERT_KINDS),
  tone: z.enum(["info", "warning", "danger"]),
  message: z.string(),
  /** In-app path to fix it, for example "/register?session=morning". */
  link: z.string(),
});
export type DashboardAlert = z.infer<typeof dashboardAlertSchema>;

/** Counts behind the owner's "Set up your farm" checklist. */
export const gettingStartedSchema = z.object({
  customers: z.number().int(),
  cows: z.number().int(),
  staff: z.number().int(),
  staff_logins: z.number().int(),
});
export type GettingStarted = z.infer<typeof gettingStartedSchema>;

export const dashboardTodaySchema = z.object({
  date: z.string(),
  milk_produced: sessionLitres.extend({ cows_milked: z.number().int() }),
  milk_given: sessionLitres.extend({ customers: z.number().int(), absent: z.number().int() }),
  register_missing: z.object({ morning: z.number().int(), evening: z.number().int() }),
  deliveries: z.object({ pending: z.number().int(), done: z.number().int() }),
  pickups: z.object({ pending: z.number().int(), done: z.number().int() }),
  attendance: attendanceCounts,
  /** Things that need doing now, only for screens the viewer may open. */
  alerts: z.array(dashboardAlertSchema),
});
export type DashboardToday = z.infer<typeof dashboardTodaySchema>;

export const dashboardCowSummarySchema = z.object({
  in_herd: z.number().int(),
  active: z.number().int(),
  dry: z.number().int(),
  sick_now: z.number().int(),
  checkups_due: z.number().int(),
  litres_today: z.number(),
  litres_yesterday: z.number(),
  top_cows: z.array(z.object({ cow_id: z.number().int(), cow_name: z.string(), litres: z.number(), average_per_day: z.number() })),
});
export type DashboardCowSummary = z.infer<typeof dashboardCowSummarySchema>;

export const dashboardEmployeeSummarySchema = z.object({
  working: z.number().int(),
  by_role: z.array(z.object({ role: z.enum(ROLES), count: z.number().int() })),
  today: attendanceCounts,
  /** This month: (present + leave + half day / 2) / marked days, as a percentage. */
  month_rate: z.number().nullable(),
  not_marked_today: z.array(z.object({ employee_id: z.number().int(), employee_name: z.string() })),
});
export type DashboardEmployeeSummary = z.infer<typeof dashboardEmployeeSummarySchema>;

export const dashboardSummarySchema = z.object({
  date: z.string(),
  today: dashboardTodaySchema,
  month: z.object({
    start_date: z.string(),
    end_date: z.string(),
    milk_produced: z.number(),
    milk_given: z.number(),
    /** Money figures are null for viewers without reports:financial. */
    sales: z.number().nullable(),
    collected: z.number().nullable(),
    expenses: z.number().nullable(),
    staff_paid: z.number().nullable(),
    profit: z.number().nullable(),
  }),
  outstanding: z.object({ total: z.number(), overdue: z.number(), overdue_count: z.number().int(), customers: z.number().int() }).nullable(),
  cows: dashboardCowSummarySchema,
  staff: dashboardEmployeeSummarySchema,
});
export type DashboardSummary = z.infer<typeof dashboardSummarySchema>;

export const dashboardSalesSchema = z.object({
  start_date: z.string(),
  end_date: z.string(),
  basis: z.string(),
  total_amount: z.number(),
  total_litres: z.number(),
  days: z.array(z.object({ date: z.string(), litres: z.number(), amount: z.number() })),
});
export type DashboardSales = z.infer<typeof dashboardSalesSchema>;

const sessionDay = z.object({ date: z.string(), morning: z.number(), evening: z.number(), litres: z.number() });

export const dashboardMilkProductionSchema = z.object({
  start_date: z.string(),
  end_date: z.string(),
  total: z.number(),
  average_per_day: z.number(),
  best_day: z.object({ date: z.string(), litres: z.number() }).nullable(),
  days: z.array(sessionDay),
});
export type DashboardMilkProduction = z.infer<typeof dashboardMilkProductionSchema>;

export const dashboardMilkSalesSchema = z.object({
  start_date: z.string(),
  end_date: z.string(),
  total_litres: z.number(),
  home_delivery_litres: z.number(),
  pickup_litres: z.number(),
  days: z.array(sessionDay),
});
export type DashboardMilkSales = z.infer<typeof dashboardMilkSalesSchema>;

const modeTotals = { cash: z.number(), upi: z.number(), bank: z.number(), total: z.number() };

export const dashboardCollectionsSchema = z.object({
  start_date: z.string(),
  end_date: z.string(),
  totals: z.object({ ...modeTotals, count: z.number().int() }),
  days: z.array(z.object({ date: z.string(), ...modeTotals })),
});
export type DashboardCollections = z.infer<typeof dashboardCollectionsSchema>;

export const dashboardOutstandingSchema = z.object({
  as_of: z.string(),
  basis: z.string(),
  total: z.number(),
  overdue: z.number(),
  customers: z.number().int(),
  ageing: z.object({ not_due: z.number(), days_1_30: z.number(), days_31_60: z.number(), over_60: z.number() }),
  top: z.array(
    z.object({
      customer_id: z.number().int(),
      customer_name: z.string(),
      bill_id: z.number().int(),
      bill_number: z.string(),
      due_date: z.string(),
      balance: z.number(),
      days_overdue: z.number().int(),
    }),
  ),
});
export type DashboardOutstanding = z.infer<typeof dashboardOutstandingSchema>;

export const dashboardExpensesSchema = z.object({
  start_date: z.string(),
  end_date: z.string(),
  basis: z.string(),
  expenses: z.number(),
  staff_paid: z.number(),
  total: z.number(),
  categories: z.array(z.object({ category: z.enum(EXPENSE_CATEGORIES), amount: z.number() })),
});
export type DashboardExpenses = z.infer<typeof dashboardExpensesSchema>;
