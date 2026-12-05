import { cowIdParamsSchema, createFeedRecordSchema, feedQuerySchema, idParamsSchema, rangeQuerySchema, updateFeedRecordSchema } from "@milk/shared";
import { created, list, noContent, ok } from "../../kernel/ApiResponse.js";
import { defineRoute, type RouteDefinition } from "../../kernel/defineRoute.js";
import { ensureCow } from "../cows/cows.service.js";
import * as feed from "./feed.service.js";

const audit = (user: { id: number }, requestId: string) => ({ actorId: user.id, requestId });

export const feedRoutes: RouteDefinition[] = [
  defineRoute("get", "/cow-feed-records", "cow-feed:read")
    .describe("List feed records (herd=true for whole-herd feed)")
    .query(feedQuerySchema)
    .handle(async ({ query }) => {
      const result = await feed.list(query);
      return list("Feed records", result.rows, result.pagination);
    }),

  defineRoute("post", "/cow-feed-records", "cow-feed:write")
    .describe("Record feed for one cow or the whole herd")
    .body(createFeedRecordSchema)
    .handle(async ({ body, user, req }) => created("Feed saved", await feed.create(body, user, audit(user, req.requestId)))),

  defineRoute("get", "/cow-feed-records/daily-summary", "cow-feed:read")
    .describe("Feed quantity and cost per day (default last 30 days)")
    .query(rangeQuerySchema)
    .handle(async ({ query }) => ok("Daily feed", await feed.dailySummary(query.startDate, query.endDate))),

  defineRoute("get", "/cow-feed-records/cost-summary", "cow-feed:read")
    .describe("Feed cost by type and by cow (default this month)")
    .query(rangeQuerySchema)
    .handle(async ({ query }) => ok("Feed cost", await feed.costSummary(query.startDate, query.endDate))),

  defineRoute("get", "/cow-feed-records/cow/:cowId", "cow-feed:read")
    .describe("Feed history of one cow")
    .params(cowIdParamsSchema)
    .query(feedQuerySchema.omit({ cow_id: true }))
    .handle(async ({ params, query }) => {
      await ensureCow(params.cowId);
      const result = await feed.list({ ...query, cow_id: params.cowId });
      return list("Feed records", result.rows, result.pagination);
    }),

  defineRoute("get", "/cow-feed-records/:id", "cow-feed:read")
    .describe("Feed record details")
    .params(idParamsSchema)
    .handle(async ({ params }) => ok("Feed record", await feed.get(params.id))),

  defineRoute("patch", "/cow-feed-records/:id", "cow-feed:write")
    .describe("Correct a feed record (audited)")
    .params(idParamsSchema)
    .body(updateFeedRecordSchema)
    .handle(async ({ params, body, user, req }) => ok("Feed record updated", await feed.update(params.id, body, audit(user, req.requestId)))),

  defineRoute("delete", "/cow-feed-records/:id", "cow-feed:write")
    .describe("Delete a wrong feed record (audited)")
    .params(idParamsSchema)
    .handle(async ({ params, user, req }) => {
      await feed.remove(params.id, audit(user, req.requestId));
      return noContent();
    }),
];
