import {
  completeDeliverySchema, deliveriesQuerySchema, deliveryDayQuerySchema, employeeIdParamsSchema, entryIdParamsSchema,
} from "@milk/shared";
import { list, ok } from "../../kernel/ApiResponse.js";
import { defineRoute, type RouteDefinition } from "../../kernel/defineRoute.js";
import * as deliveries from "./deliveries.service.js";

const VIEW = ["deliveries:read", "deliveries:write", "deliveries:own"] as const;
const COMPLETE = ["deliveries:write", "deliveries:own"] as const;

export const deliveryRoutes: RouteDefinition[] = [
  defineRoute("get", "/deliveries", VIEW)
    .describe("List home-delivery (default) or pickup records")
    .query(deliveriesQuerySchema)
    .handle(async ({ query, user }) => {
      const result = await deliveries.list(query, user);
      return list("Deliveries", result.rows, result.pagination);
    }),

  defineRoute("get", "/deliveries/today", VIEW)
    .describe("Today's home-delivery worklist, pending first")
    .query(deliveryDayQuerySchema)
    .handle(async ({ query, user }) => ok("Today's deliveries", await deliveries.dayList("home_delivery", query.date, query.session, user))),

  defineRoute("get", "/deliveries/summary", ["deliveries:read", "deliveries:write", "deliveries:own"])
    .describe("Pending and completed counts and litres for a date")
    .query(deliveryDayQuerySchema)
    .handle(async ({ query }) => ok("Delivery summary", await deliveries.summary(query.date))),

  defineRoute("get", "/deliveries/pickups", ["deliveries:read", "deliveries:write"])
    .describe("Customer pickup entries for a date, waiting first")
    .query(deliveryDayQuerySchema)
    .handle(async ({ query, user }) => ok("Pickups", await deliveries.dayList("pickup", query.date, query.session, user))),

  defineRoute("get", "/deliveries/employee/:employeeId", VIEW)
    .describe("Delivery history of one employee")
    .params(employeeIdParamsSchema)
    .query(deliveriesQuerySchema)
    .handle(async ({ params, query, user }) => {
      const result = await deliveries.forEmployee(params.employeeId, query, user);
      return list("Delivery history", result.rows, result.pagination);
    }),

  defineRoute("get", "/deliveries/:entryId", VIEW)
    .describe("Fulfilment details for a daily entry")
    .params(entryIdParamsSchema)
    .handle(async ({ params, user }) => ok("Delivery", await deliveries.get(params.entryId, user))),

  defineRoute("patch", "/deliveries/:entryId/complete", COMPLETE)
    .describe("Mark a home delivery done (sets delivered_by and delivered_at; repeat-safe)")
    .params(entryIdParamsSchema)
    .body(completeDeliverySchema)
    .handle(async ({ params, body, user, req }) =>
      ok("Marked delivered", await deliveries.complete(params.entryId, body, user, { actorId: user.id, requestId: req.requestId })),
    ),

  defineRoute("patch", "/deliveries/:entryId/pickup-confirm", "deliveries:write")
    .describe("Confirm a customer collected their milk (repeat-safe)")
    .params(entryIdParamsSchema)
    .handle(async ({ params, user }) => ok("Pickup confirmed", await deliveries.confirmPickup(params.entryId, user))),
];
