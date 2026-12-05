import { auditLogsQuerySchema, idParamsSchema } from "@milk/shared";
import { list, ok } from "../../kernel/ApiResponse.js";
import { defineRoute, type RouteDefinition } from "../../kernel/defineRoute.js";
import * as audit from "./audit.service.js";

/** Extension endpoints (owner only): the trail every change, correction and deletion writes. */
export const auditRoutes: RouteDefinition[] = [
  defineRoute("get", "/audit-logs", "audit-logs:read")
    .describe("Extension: who changed what and when, with filters (owner only)")
    .query(auditLogsQuerySchema)
    .handle(async ({ query }) => {
      const result = await audit.list(query);
      return list("Activity", result.rows, result.pagination);
    }),

  defineRoute("get", "/audit-logs/filters", "audit-logs:read")
    .describe("Extension: what, which actions and who, for the activity log filters")
    .handle(async () => ok("Activity filters", await audit.filters())),

  defineRoute("get", "/audit-logs/:id", "audit-logs:read")
    .describe("Extension: one change with the record before and after")
    .params(idParamsSchema)
    .handle(async ({ params }) => ok("Activity", await audit.get(params.id))),
];
