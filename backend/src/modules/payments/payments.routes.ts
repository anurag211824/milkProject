import {
  createPaymentSchema, customerIdParamsSchema, dailyReportQuerySchema, idParamsSchema, monthlyReportQuerySchema,
  paymentsQuerySchema, reversePaymentSchema, billRangeQuerySchema,
} from "@milk/shared";
import { z } from "zod";
import { queryOne } from "../../db/query.js";
import { ApiError } from "../../kernel/ApiError.js";
import { created, list, ok } from "../../kernel/ApiResponse.js";
import { defineRoute, type RouteDefinition } from "../../kernel/defineRoute.js";
import * as reports from "./paymentReports.service.js";
import * as payments from "./payments.service.js";

const audit = (user: { id: number }, requestId: string) => ({ actorId: user.id, requestId });
const billIdParams = z.object({ billId: z.coerce.number().int().positive() }).strict();
const subQuery = paymentsQuerySchema.omit({ customer_id: true, bill_id: true });

async function ensureRow(table: "customers" | "bills", id: number, label: string): Promise<void> {
  if (!(await queryOne<{ id: number }>(`SELECT id FROM ${table} WHERE id = $1`, [id]))) throw ApiError.notFound(`${label} not found`);
}

export const paymentRoutes: RouteDefinition[] = [
  defineRoute("get", "/payments", ["payments:read", "payments:own"])
    .describe("List payments (delivery staff see only what they collected)")
    .query(paymentsQuerySchema)
    .handle(async ({ query, user }) => {
      const result = await payments.list(query, user);
      return list("Payments", result.rows, result.pagination);
    }),

  defineRoute("post", "/payments", ["payments:write", "payments:own"])
    .describe("Record a payment against a bill, or an advance when bill_id is left out")
    .body(createPaymentSchema)
    .handle(async ({ body, user, req }) => created("Payment recorded", await payments.create(body, user, audit(user, req.requestId)))),

  defineRoute("get", "/payments/summary", "payments:read")
    .describe("Collections by mode for a period (default this month)")
    .query(billRangeQuerySchema)
    .handle(async ({ query }) => ok("Payment summary", await reports.summary(query.startDate, query.endDate))),

  defineRoute("get", "/payments/daily-report", "payments:read")
    .describe("One day's cash / UPI / bank collections with every payment")
    .query(dailyReportQuerySchema)
    .handle(async ({ query }) => ok("Daily collections", await reports.dailyReport(query.date))),

  defineRoute("get", "/payments/monthly-report", "payments:read")
    .describe("A month's collections day by day")
    .query(monthlyReportQuerySchema)
    .handle(async ({ query }) => ok("Monthly collections", await reports.monthlyReport(query.month))),

  defineRoute("get", "/payments/unallocated", "payments:read")
    .describe("Advances not yet applied to a bill")
    .query(subQuery)
    .handle(async ({ query, user }) => {
      const result = await payments.list(query, user, { unallocated: true });
      return list("Advances", result.rows, result.pagination);
    }),

  defineRoute("get", "/payments/customer/:customerId", "payments:read")
    .describe("Payment history of a customer")
    .params(customerIdParamsSchema)
    .query(subQuery)
    .handle(async ({ params, query, user }) => {
      await ensureRow("customers", params.customerId, "Customer");
      const result = await payments.list({ ...query, customer_id: params.customerId }, user);
      return list("Payments", result.rows, result.pagination);
    }),

  defineRoute("get", "/payments/bill/:billId", "payments:read")
    .describe("Payments applied to a bill")
    .params(billIdParams)
    .query(subQuery)
    .handle(async ({ params, query, user }) => {
      await ensureRow("bills", params.billId, "Bill");
      const result = await payments.list({ ...query, bill_id: params.billId }, user);
      return list("Payments", result.rows, result.pagination);
    }),

  defineRoute("get", "/payments/:id", ["payments:read", "payments:own"])
    .describe("Payment details")
    .params(idParamsSchema)
    .handle(async ({ params, user }) => ok("Payment", await payments.get(params.id, user))),

  defineRoute("post", "/payments/:id/reverse", "payments:reverse")
    .describe("Reverse a wrong payment (never deleted; bill recomputed; audited)")
    .params(idParamsSchema)
    .body(reversePaymentSchema)
    .handle(async ({ params, body, user, req }) => ok("Payment reversed", await payments.reverse(params.id, body, user, audit(user, req.requestId)))),
];
