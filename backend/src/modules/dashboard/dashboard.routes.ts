import { dashboardRangeQuerySchema } from "@milk/shared";
import { ok } from "../../kernel/ApiResponse.js";
import { defineRoute, type RouteDefinition } from "../../kernel/defineRoute.js";
import * as charts from "./charts.service.js";
import { chartRange, monthToDate } from "./dashboardRange.js";
import * as dashboard from "./dashboard.service.js";
import { today } from "./today.service.js";

/** Operational cards need dashboard:read; money cards need reports:financial (owner, manager, accountant). */
export const dashboardRoutes: RouteDefinition[] = [
  defineRoute("get", "/dashboard/summary", "dashboard:read")
    .describe("Home screen in one call: today, this month, money owed, herd and staff (money only with reports:financial)")
    .handle(async ({ user }) => ok("Dashboard", await dashboard.summary(user))),

  defineRoute("get", "/dashboard/today", "dashboard:read")
    .describe("Today's milk, register, deliveries and attendance, with alerts for what still needs doing")
    .handle(async ({ user }) => ok("Today", await today(user))),

  defineRoute("get", "/dashboard/sales", "reports:financial")
    .describe("Value of milk given to customers per day (default the last 30 days)")
    .query(dashboardRangeQuerySchema)
    .handle(async ({ query }) => {
      const range = chartRange(query.startDate, query.endDate);
      return ok("Sales", await charts.sales(range.start, range.end));
    }),

  defineRoute("get", "/dashboard/milk-production", "dashboard:read")
    .describe("Litres milked per day and session (default the last 30 days)")
    .query(dashboardRangeQuerySchema)
    .handle(async ({ query }) => {
      const range = chartRange(query.startDate, query.endDate);
      return ok("Milk production", await charts.milkProduction(range.start, range.end));
    }),

  defineRoute("get", "/dashboard/milk-sales", "dashboard:read")
    .describe("Litres given to customers per day and session, home delivery vs pickup (default the last 30 days)")
    .query(dashboardRangeQuerySchema)
    .handle(async ({ query }) => {
      const range = chartRange(query.startDate, query.endDate);
      return ok("Milk given", await charts.milkSales(range.start, range.end));
    }),

  defineRoute("get", "/dashboard/collections", "reports:financial")
    .describe("Money received per day by cash, UPI and bank (default the last 30 days)")
    .query(dashboardRangeQuerySchema)
    .handle(async ({ query }) => {
      const range = chartRange(query.startDate, query.endDate);
      return ok("Collections", await charts.collections(range.start, range.end));
    }),

  defineRoute("get", "/dashboard/outstanding", "reports:financial")
    .describe("Money customers owe now, by age, with the biggest balances")
    .handle(async () => ok("Outstanding", await charts.outstanding())),

  defineRoute("get", "/dashboard/expenses", "reports:financial")
    .describe("Expenses by category plus staff pay (default this month)")
    .query(dashboardRangeQuerySchema)
    .handle(async ({ query }) => {
      const range = monthToDate(query.startDate, query.endDate);
      return ok("Expenses", await charts.expenses(range.start, range.end));
    }),

  defineRoute("get", "/dashboard/cow-summary", "dashboard:read")
    .describe("Herd counts, sick cows, checkups this week, today's litres and the month's best cows")
    .handle(async () => ok("Cows", await dashboard.cowSummary())),

  defineRoute("get", "/dashboard/employee-summary", "dashboard:read")
    .describe("Staff working by role, today's attendance and this month's attendance rate")
    .handle(async () => ok("Staff", await dashboard.employeeSummary())),
];
