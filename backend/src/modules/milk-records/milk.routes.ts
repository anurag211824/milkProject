import {
  bulkMilkRecordsSchema, createMilkRecordSchema, dayQuerySchema, idParamsSchema, milkRecordsQuerySchema, milkSheetQuerySchema,
  monthQuerySchema, rangeQuerySchema, updateMilkRecordSchema,
} from "@milk/shared";
import { created, list, noContent, ok } from "../../kernel/ApiResponse.js";
import { defineRoute, type RouteDefinition } from "../../kernel/defineRoute.js";
import * as reports from "./milkReports.service.js";
import * as milk from "./milk.service.js";

const READ = ["milk-records:read", "milk-records:own"] as const;
const WRITE = ["milk-records:write", "milk-records:own"] as const;
const audit = (user: { id: number }, requestId: string) => ({ actorId: user.id, requestId });

export const milkRoutes: RouteDefinition[] = [
  defineRoute("get", "/milk-records", READ)
    .describe("List milk production records (milkers see their own)")
    .query(milkRecordsQuerySchema)
    .handle(async ({ query, user }) => {
      const result = await milk.list(query, user);
      return list("Milk records", result.rows, result.pagination);
    }),

  defineRoute("post", "/milk-records", WRITE)
    .describe("Record one cow's milk for a session (0 litres needs a reason)")
    .body(createMilkRecordSchema)
    .handle(async ({ body, user }) => created("Milk saved", await milk.create(body, user))),

  defineRoute("post", "/milk-records/bulk", WRITE)
    .describe("Record many cows at once (all or nothing)")
    .body(bulkMilkRecordsSchema)
    .handle(async ({ body, user }) => {
      const saved = await milk.createBulk(body, user);
      return created(`${saved.length} record${saved.length === 1 ? "" : "s"} saved`, saved);
    }),

  defineRoute("get", "/milk-records/sheet", ["milk-records:read", "milk-records:write", "milk-records:own"])
    .describe("Extension: the milking grid for a date and session, pre-filled with each cow's last litres")
    .query(milkSheetQuerySchema)
    .handle(async ({ query }) => ok("Milking sheet", await milk.sheet(query.date, query.session))),

  defineRoute("get", "/milk-records/daily-summary", "milk-records:read")
    .describe("Daily production total by session")
    .query(dayQuerySchema)
    .handle(async ({ query }) => ok("Daily production", await reports.dailySummary(query.date))),

  defineRoute("get", "/milk-records/monthly-summary", "milk-records:read")
    .describe("A month's production day by day")
    .query(monthQuerySchema)
    .handle(async ({ query }) => ok("Monthly production", await reports.monthlySummary(query.month))),

  defineRoute("get", "/milk-records/cow-ranking", "milk-records:read")
    .describe("Cows ranked by litres for a period (default this month)")
    .query(rangeQuerySchema)
    .handle(async ({ query }) => ok("Cow ranking", await reports.ranking(query.startDate, query.endDate))),

  defineRoute("get", "/milk-records/no-milk", "milk-records:read")
    .describe("Records with no milk and their reason")
    .query(milkRecordsQuerySchema)
    .handle(async ({ query, user }) => {
      const result = await milk.list(query, user, true);
      return list("No-milk records", result.rows, result.pagination);
    }),

  defineRoute("get", "/milk-records/:id", READ)
    .describe("Get one record")
    .params(idParamsSchema)
    .handle(async ({ params, user }) => ok("Milk record", await milk.get(params.id, user))),

  defineRoute("patch", "/milk-records/:id", WRITE)
    .describe("Correct a record (milkers: only their own, only today)")
    .params(idParamsSchema)
    .body(updateMilkRecordSchema)
    .handle(async ({ params, body, user, req }) => ok("Milk record updated", await milk.update(params.id, body, user, audit(user, req.requestId)))),

  defineRoute("delete", "/milk-records/:id", "milk-records:write")
    .describe("Delete a wrong record (audited)")
    .params(idParamsSchema)
    .handle(async ({ params, user, req }) => {
      await milk.remove(params.id, user, audit(user, req.requestId));
      return noContent();
    }),
];
