import {
  bulkEntriesSchema, calendarQuerySchema, createEntrySchema, customerIdParamsSchema, dateSessionQuerySchema,
  entriesQuerySchema, idParamsSchema, registerQuerySchema, updateEntrySchema,
} from "@milk/shared";
import { created, list, noContent, ok } from "../../kernel/ApiResponse.js";
import { defineRoute, type RouteDefinition } from "../../kernel/defineRoute.js";
import * as entries from "./entries.service.js";
import * as register from "./register.service.js";

const audit = (user: { id: number }, requestId: string) => ({ actorId: user.id, requestId });

export const entryRoutes: RouteDefinition[] = [
  defineRoute("get", "/daily-entries", "daily-entries:read")
    .describe("List entries with filters")
    .query(entriesQuerySchema)
    .handle(async ({ query }) => {
      const result = await entries.list(query);
      return list("Milk entries", result.rows, result.pagination);
    }),

  defineRoute("post", "/daily-entries", "daily-entries:write")
    .describe("Create one daily entry (litres, rate and mode default from the plan)")
    .body(createEntrySchema)
    .handle(async ({ body }) => created("Entry saved", await entries.create(body))),

  defineRoute("post", "/daily-entries/bulk", "daily-entries:write")
    .describe("Create entries for many customers at once (all or nothing)")
    .body(bulkEntriesSchema)
    .handle(async ({ body }) => {
      const saved = await entries.createBulk(body);
      return created(`${saved.length} entr${saved.length === 1 ? "y" : "ies"} saved`, saved);
    }),

  defineRoute("get", "/daily-entries/summary", "daily-entries:read")
    .describe("Totals for a date (default today) and optional session")
    .query(dateSessionQuerySchema)
    .handle(async ({ query }) => ok("Entry summary", await register.summary(query.date, query.session))),

  defineRoute("get", "/daily-entries/missing", "daily-entries:read")
    .describe("Expected customer sessions with no entry yet")
    .query(dateSessionQuerySchema)
    .handle(async ({ query }) => ok("Missing entries", await register.missing(query.date, query.session))),

  defineRoute("get", "/daily-entries/register", "daily-entries:read")
    .describe("Extension: the register grid for a date and session (expected customers plus their entries)")
    .query(registerQuerySchema)
    .handle(async ({ query }) => ok("Register", await register.register(query.date, query.session))),

  defineRoute("get", "/daily-entries/customer/:customerId/calendar", ["daily-entries:read", "customers:read"])
    .describe("A customer's entries day by day over a date range (default 12 months)")
    .params(customerIdParamsSchema)
    .query(calendarQuerySchema)
    .handle(async ({ params, query }) =>
      ok("Customer calendar", await register.calendar(params.customerId, query.startDate, query.endDate)),
    ),

  defineRoute("get", "/daily-entries/:id", "daily-entries:read")
    .describe("Get one entry")
    .params(idParamsSchema)
    .handle(async ({ params }) => ok("Milk entry", await entries.get(params.id))),

  defineRoute("patch", "/daily-entries/:id", "daily-entries:write")
    .describe("Edit an unbilled entry")
    .params(idParamsSchema)
    .body(updateEntrySchema)
    .handle(async ({ params, body, user, req }) => ok("Entry updated", await entries.update(params.id, body, audit(user, req.requestId)))),

  defineRoute("delete", "/daily-entries/:id", "daily-entries:write")
    .describe("Delete an unbilled entry (audited)")
    .params(idParamsSchema)
    .handle(async ({ params, user, req }) => {
      await entries.remove(params.id, audit(user, req.requestId));
      return noContent();
    }),

  defineRoute("post", "/daily-entries/:id/mark-absent", "daily-entries:write")
    .describe("Mark an unbilled entry absent (0 litres, 0 amount)")
    .params(idParamsSchema)
    .handle(async ({ params, user, req }) => ok("Marked absent", await entries.markAbsent(params.id, audit(user, req.requestId)))),
];
