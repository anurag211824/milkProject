import {
  cowStatusSchema, cowsQuerySchema, createCowSchema, feedQuerySchema, healthQuerySchema, idParamsSchema, milkRecordsQuerySchema,
  productionQuerySchema, updateCowSchema,
} from "@milk/shared";
import { created, list, ok } from "../../kernel/ApiResponse.js";
import { defineRoute, type RouteDefinition } from "../../kernel/defineRoute.js";
import * as feed from "../cow-feed-records/feed.service.js";
import * as health from "../cow-health-records/health.service.js";
import * as milk from "../milk-records/milk.service.js";
import * as cows from "./cows.service.js";

const audit = (user: { id: number }, requestId: string) => ({ actorId: user.id, requestId });

export const cowRoutes: RouteDefinition[] = [
  defineRoute("get", "/cows", "cows:read")
    .describe("List cows with recent average litres and latest health")
    .query(cowsQuerySchema)
    .handle(async ({ query }) => {
      const result = await cows.list(query);
      return list("Cows", result.rows, result.pagination);
    }),

  defineRoute("post", "/cows", "cows:write")
    .describe("Register a cow")
    .body(createCowSchema)
    .handle(async ({ body, user, req }) => created("Cow added", await cows.create(body, audit(user, req.requestId)))),

  defineRoute("get", "/cows/status-summary", "cows:read")
    .describe("Count cows by status (and sick now)")
    .handle(async () => ok("Cow summary", await cows.statusSummary())),

  defineRoute("get", "/cows/:id", "cows:read")
    .describe("Cow details")
    .params(idParamsSchema)
    .handle(async ({ params }) => ok("Cow", await cows.get(params.id))),

  defineRoute("patch", "/cows/:id", "cows:write")
    .describe("Update cow profile fields")
    .params(idParamsSchema)
    .body(updateCowSchema)
    .handle(async ({ params, body, user, req }) => ok("Cow updated", await cows.update(params.id, body, audit(user, req.requestId)))),

  defineRoute("patch", "/cows/:id/status", "cows:write")
    .describe("Change status: active, dry, sold or dead (sold and dead are final)")
    .params(idParamsSchema)
    .body(cowStatusSchema)
    .handle(async ({ params, body, user, req }) => ok("Status changed", await cows.setStatus(params.id, body, audit(user, req.requestId)))),

  defineRoute("get", "/cows/:id/milk-records", ["milk-records:read", "milk-records:own"])
    .describe("A cow's milk records")
    .params(idParamsSchema)
    .query(milkRecordsQuerySchema.omit({ cow_id: true }))
    .handle(async ({ params, query, user }) => {
      await cows.ensureCow(params.id);
      const result = await milk.list({ ...query, cow_id: params.id }, user);
      return list("Milk records", result.rows, result.pagination);
    }),

  defineRoute("get", "/cows/:id/health-records", "cow-health:read")
    .describe("A cow's health history")
    .params(idParamsSchema)
    .query(healthQuerySchema.omit({ cow_id: true }))
    .handle(async ({ params, query }) => {
      await cows.ensureCow(params.id);
      const result = await health.list({ ...query, cow_id: params.id });
      return list("Health records", result.rows, result.pagination);
    }),

  defineRoute("get", "/cows/:id/feed-records", "cow-feed:read")
    .describe("A cow's feed records")
    .params(idParamsSchema)
    .query(feedQuerySchema.omit({ cow_id: true }))
    .handle(async ({ params, query }) => {
      await cows.ensureCow(params.id);
      const result = await feed.list({ ...query, cow_id: params.id });
      return list("Feed records", result.rows, result.pagination);
    }),

  defineRoute("get", "/cows/:id/production-summary", ["cows:read"])
    .describe("Production statistics and day-by-day litres (default 12 months)")
    .params(idParamsSchema)
    .query(productionQuerySchema)
    .handle(async ({ params, query }) => ok("Production", await cows.production(params.id, query.startDate, query.endDate))),
];
