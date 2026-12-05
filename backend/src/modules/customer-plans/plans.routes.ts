import {
  activePlansQuerySchema, closePlanSchema, createPlanSchema, customerIdParamsSchema, idParamsSchema, plansQuerySchema,
  updatePlanSchema,
} from "@milk/shared";
import { created, list, ok } from "../../kernel/ApiResponse.js";
import { defineRoute, type RouteDefinition } from "../../kernel/defineRoute.js";
import * as plans from "./plans.service.js";

const audit = (user: { id: number }, requestId: string) => ({ actorId: user.id, requestId });

export const planRoutes: RouteDefinition[] = [
  defineRoute("get", "/customer-plans", "customers:read")
    .describe("List plans with customer/date filters")
    .query(plansQuerySchema)
    .handle(async ({ query }) => {
      const result = await plans.list(query);
      return list("Plans", result.rows, result.pagination);
    }),

  defineRoute("post", "/customer-plans", "customers:write")
    .describe("Create a customer plan (close_previous ends the running plan the day before)")
    .body(createPlanSchema)
    .handle(async ({ body, user, req }) => created("Plan saved", await plans.create(body, audit(user, req.requestId)))),

  defineRoute("get", "/customer-plans/active", "customers:read")
    .describe("List plans active on a date (default today)")
    .query(activePlansQuerySchema)
    .handle(async ({ query }) => {
      const result = await plans.listActive(query);
      return list("Active plans", result.rows, result.pagination);
    }),

  defineRoute("get", "/customer-plans/:id", "customers:read")
    .describe("Get plan details")
    .params(idParamsSchema)
    .handle(async ({ params }) => ok("Plan", await plans.get(params.id))),

  defineRoute("patch", "/customer-plans/:id", "customers:write")
    .describe("Update a plan that has no milk entries yet")
    .params(idParamsSchema)
    .body(updatePlanSchema)
    .handle(async ({ params, body, user, req }) => ok("Plan updated", await plans.update(params.id, body, audit(user, req.requestId)))),

  defineRoute("patch", "/customer-plans/:id/close", "customers:write")
    .describe("Set an end date (default today) and close a plan")
    .params(idParamsSchema)
    .body(closePlanSchema)
    .handle(async ({ params, body, user, req }) =>
      ok("Plan closed", await plans.close(params.id, body.end_date, audit(user, req.requestId))),
    ),

  defineRoute("get", "/customers/:customerId/plans", "customers:read")
    .describe("Get a customer's plan history")
    .params(customerIdParamsSchema)
    .query(plansQuerySchema.omit({ customer_id: true }))
    .handle(async ({ params, query }) => {
      const result = await plans.list({ ...query, customer_id: params.customerId });
      return list("Plan history", result.rows, result.pagination);
    }),

  defineRoute("get", "/customers/:customerId/active-plan", "customers:read")
    .describe("Get the plan effective today (null when none)")
    .params(customerIdParamsSchema)
    .handle(async ({ params }) => ok("Active plan", await plans.activeFor(params.customerId))),
];
