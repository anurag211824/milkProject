import {
  createStockSchema, dayQuerySchema, idParamsSchema, monthQuerySchema, rangeQuerySchema, sessionParamsSchema, stockQuerySchema,
  updateStockSchema,
} from "@milk/shared";
import { created, list, ok } from "../../kernel/ApiResponse.js";
import { defineRoute, type RouteDefinition } from "../../kernel/defineRoute.js";
import * as reports from "./stockReports.service.js";
import * as stock from "./stock.service.js";

const audit = (user: { id: number }, requestId: string) => ({ actorId: user.id, requestId });

export const stockRoutes: RouteDefinition[] = [
  defineRoute("get", "/daily-stock", "daily-stock:read")
    .describe("List saved stock records")
    .query(stockQuerySchema)
    .handle(async ({ query }) => {
      const result = await stock.list(query);
      return list("Stock", result.rows, result.pagination);
    }),

  defineRoute("post", "/daily-stock", "daily-stock:write")
    .describe("Save a session's stock (produced and sold default to the recorded figures)")
    .body(createStockSchema)
    .handle(async ({ body, user, req }) => created("Stock saved", await stock.create(body, user, audit(user, req.requestId)))),

  defineRoute("get", "/daily-stock/daily-summary", "daily-stock:read")
    .describe("A day's stock for both sessions next to the recorded figures")
    .query(dayQuerySchema)
    .handle(async ({ query }) => ok("Daily stock", await reports.daily(query.date))),

  defineRoute("get", "/daily-stock/monthly-summary", "daily-stock:read")
    .describe("A month's stock totals day by day")
    .query(monthQuerySchema)
    .handle(async ({ query }) => ok("Monthly stock", await reports.monthly(query.month))),

  defineRoute("get", "/daily-stock/reconciliation", "daily-stock:read")
    .describe("Produced vs sold vs wasted, with differences flagged (default last 7 days)")
    .query(rangeQuerySchema)
    .handle(async ({ query }) => ok("Reconciliation", await reports.reconciliation(query.startDate, query.endDate))),

  defineRoute("get", "/daily-stock/session/:session", "daily-stock:read")
    .describe("Stock records of the morning or evening session")
    .params(sessionParamsSchema)
    .query(stockQuerySchema.omit({ session: true }))
    .handle(async ({ params, query }) => {
      const result = await stock.list({ ...query, session: params.session });
      return list("Stock", result.rows, result.pagination);
    }),

  defineRoute("get", "/daily-stock/:id", "daily-stock:read")
    .describe("Stock details")
    .params(idParamsSchema)
    .handle(async ({ params }) => ok("Stock", await stock.get(params.id))),

  defineRoute("patch", "/daily-stock/:id", "daily-stock:write")
    .describe("Update a stock record (or take the recorded figures); audited")
    .params(idParamsSchema)
    .body(updateStockSchema)
    .handle(async ({ params, body, user, req }) => ok("Stock updated", await stock.update(params.id, body, audit(user, req.requestId)))),
];
