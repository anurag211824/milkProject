import { createExpenseSchema, expensesQuerySchema, idParamsSchema, monthParamsQuerySchema, rangeQuerySchema, updateExpenseSchema } from "@milk/shared";
import { created, list, noContent, ok } from "../../kernel/ApiResponse.js";
import { defineRoute, type RouteDefinition } from "../../kernel/defineRoute.js";
import * as summaries from "./expenseSummaries.service.js";
import * as expenses from "./expenses.service.js";

const audit = (user: { id: number }, requestId: string) => ({ actorId: user.id, requestId });

export const expenseRoutes: RouteDefinition[] = [
  defineRoute("get", "/expenses", "expenses:read")
    .describe("List farm expenses")
    .query(expensesQuerySchema)
    .handle(async ({ query }) => {
      const result = await expenses.list(query);
      return list("Expenses", result.rows, result.pagination);
    }),

  defineRoute("post", "/expenses", "expenses:write")
    .describe("Record an expense (staff pay goes in Payroll)")
    .body(createExpenseSchema)
    .handle(async ({ body, user, req }) => created("Expense saved", await expenses.create(body, user, audit(user, req.requestId)))),

  defineRoute("get", "/expenses/daily-summary", "expenses:read")
    .describe("Spending per day (default the last 30 days)")
    .query(rangeQuerySchema)
    .handle(async ({ query }) => ok("Daily expenses", await summaries.daily(query.startDate, query.endDate))),

  defineRoute("get", "/expenses/monthly-summary", "expenses:read")
    .describe("A month of spending by category and day")
    .query(monthParamsQuerySchema)
    .handle(async ({ query }) => ok("Monthly expenses", await summaries.monthly(query.month))),

  defineRoute("get", "/expenses/category-summary", "expenses:read")
    .describe("Spending per category (default this month)")
    .query(rangeQuerySchema)
    .handle(async ({ query }) => ok("Expenses by category", await summaries.byCategories(query.startDate, query.endDate))),

  defineRoute("get", "/expenses/:id", "expenses:read")
    .describe("Expense details")
    .params(idParamsSchema)
    .handle(async ({ params }) => ok("Expense", await expenses.get(params.id))),

  defineRoute("patch", "/expenses/:id", "expenses:write")
    .describe("Correct an expense (audited)")
    .params(idParamsSchema)
    .body(updateExpenseSchema)
    .handle(async ({ params, body, user, req }) => ok("Expense updated", await expenses.update(params.id, body, audit(user, req.requestId)))),

  defineRoute("delete", "/expenses/:id", "expenses:write")
    .describe("Delete an expense entered by mistake (audited)")
    .params(idParamsSchema)
    .handle(async ({ params, user, req }) => {
      await expenses.remove(params.id, audit(user, req.requestId));
      return noContent();
    }),
];
