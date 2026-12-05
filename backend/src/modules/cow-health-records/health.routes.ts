import {
  cowIdParamsSchema, createHealthRecordSchema, employeeIdParamsSchema, healthQuerySchema, idParamsSchema,
  upcomingCheckupsQuerySchema, updateHealthRecordSchema,
} from "@milk/shared";
import { created, list, ok } from "../../kernel/ApiResponse.js";
import { defineRoute, type RouteDefinition } from "../../kernel/defineRoute.js";
import { ensureCow } from "../cows/cows.service.js";
import * as health from "./health.service.js";

const audit = (user: { id: number }, requestId: string) => ({ actorId: user.id, requestId });

export const healthRoutes: RouteDefinition[] = [
  defineRoute("get", "/cow-health-records", "cow-health:read")
    .describe("List health records")
    .query(healthQuerySchema)
    .handle(async ({ query }) => {
      const result = await health.list(query);
      return list("Health records", result.rows, result.pagination);
    }),

  defineRoute("post", "/cow-health-records", "cow-health:write")
    .describe("Record a health check (a vet recording is the vet by default)")
    .body(createHealthRecordSchema)
    .handle(async ({ body, user, req }) => created("Health check saved", await health.create(body, user, audit(user, req.requestId)))),

  defineRoute("get", "/cow-health-records/upcoming-checkups", "cow-health:read")
    .describe("Checkups due in a window (default next 14 days), overdue ones included")
    .query(upcomingCheckupsQuerySchema)
    .handle(async ({ query }) => ok("Upcoming checkups", await health.upcoming(query.startDate, query.endDate))),

  defineRoute("get", "/cow-health-records/sick-cows", "cow-health:read")
    .describe("Cows whose latest check is sick or under treatment")
    .handle(async () => ok("Sick cows", await health.sickCows())),

  defineRoute("get", "/cow-health-records/cow/:cowId", "cow-health:read")
    .describe("Health history of one cow")
    .params(cowIdParamsSchema)
    .query(healthQuerySchema.omit({ cow_id: true }))
    .handle(async ({ params, query }) => {
      await ensureCow(params.cowId);
      const result = await health.list({ ...query, cow_id: params.cowId });
      return list("Health records", result.rows, result.pagination);
    }),

  defineRoute("get", "/cow-health-records/vet/:employeeId", "cow-health:read")
    .describe("Records entered for a vet")
    .params(employeeIdParamsSchema)
    .query(healthQuerySchema.omit({ vet_id: true }))
    .handle(async ({ params, query }) => {
      const result = await health.forVet(params.employeeId, query);
      return list("Health records", result.rows, result.pagination);
    }),

  defineRoute("get", "/cow-health-records/:id", "cow-health:read")
    .describe("Get a health record")
    .params(idParamsSchema)
    .handle(async ({ params }) => ok("Health record", await health.get(params.id))),

  defineRoute("patch", "/cow-health-records/:id", "cow-health:write")
    .describe("Update a health record (audited)")
    .params(idParamsSchema)
    .body(updateHealthRecordSchema)
    .handle(async ({ params, body, user, req }) => ok("Health record updated", await health.update(params.id, body, user, audit(user, req.requestId)))),
];
