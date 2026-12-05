import {
  createCustomerSchema, customerRangeQuerySchema, customersQuerySchema, customerStatusSchema, entriesQuerySchema,
  idParamsSchema, ledgerQuerySchema, updateCustomerSchema,
} from "@milk/shared";
import { created, list, ok } from "../../kernel/ApiResponse.js";
import { defineRoute, type RouteDefinition } from "../../kernel/defineRoute.js";
import * as entries from "../daily-entries/entries.service.js";
import * as customers from "./customers.service.js";
import { customerLedger } from "./ledger.js";

const audit = (user: { id: number }, requestId: string) => ({ actorId: user.id, requestId });

export const customerRoutes: RouteDefinition[] = [
  defineRoute("get", "/customers", "customers:read")
    .describe("List customers with search, filters and their plan for today")
    .query(customersQuerySchema)
    .handle(async ({ query }) => {
      const result = await customers.list(query);
      return list("Customers", result.rows, result.pagination);
    }),

  defineRoute("post", "/customers", "customers:write")
    .describe("Create a customer, optionally with their first milk plan")
    .body(createCustomerSchema)
    .handle(async ({ body, user, req }) => created("Customer added", await customers.create(body, audit(user, req.requestId)))),

  defineRoute("get", "/customers/:id", "customers:read")
    .describe("Get one customer profile")
    .params(idParamsSchema)
    .handle(async ({ params }) => ok("Customer", await customers.get(params.id))),

  defineRoute("patch", "/customers/:id", "customers:write")
    .describe("Update name, WhatsApp number or address")
    .params(idParamsSchema)
    .body(updateCustomerSchema)
    .handle(async ({ params, body, user, req }) => ok("Customer updated", await customers.update(params.id, body, audit(user, req.requestId)))),

  defineRoute("patch", "/customers/:id/status", "customers:write")
    .describe("Activate or deactivate a customer (records are kept)")
    .params(idParamsSchema)
    .body(customerStatusSchema)
    .handle(async ({ params, body, user, req }) =>
      ok(body.is_active ? "Customer activated" : "Customer deactivated", await customers.setStatus(params.id, body.is_active, audit(user, req.requestId))),
    ),

  defineRoute("get", "/customers/:id/ledger", ["customers:read", "bills:read"])
    .describe("Customer ledger: bills, payments and running balance")
    .params(idParamsSchema)
    .query(ledgerQuerySchema)
    .handle(async ({ params, query }) => {
      await customers.ensureExists(params.id);
      return ok("Ledger", await customerLedger(params.id, query.startDate, query.endDate));
    }),

  defineRoute("get", "/customers/:id/entries", ["customers:read", "daily-entries:read"])
    .describe("Get a customer's daily milk entries")
    .params(idParamsSchema)
    .query(entriesQuerySchema.omit({ customer_id: true }))
    .handle(async ({ params, query }) => {
      await customers.ensureExists(params.id);
      const result = await entries.list({ ...query, customer_id: params.id });
      return list("Milk entries", result.rows, result.pagination);
    }),

  defineRoute("get", "/customers/:id/bills", ["customers:read", "bills:read"])
    .describe("Get a customer's bills")
    .params(idParamsSchema)
    .query(customerRangeQuerySchema)
    .handle(async ({ params, query }) => {
      const result = await customers.bills(params.id, query);
      return list("Bills", result.rows, result.pagination);
    }),

  defineRoute("get", "/customers/:id/payments", ["customers:read", "payments:read"])
    .describe("Get a customer's payment history")
    .params(idParamsSchema)
    .query(customerRangeQuerySchema)
    .handle(async ({ params, query }) => {
      const result = await customers.payments(params.id, query);
      return list("Payments", result.rows, result.pagination);
    }),
];
