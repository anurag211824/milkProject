import {
  billPreviewSchema, billRangeQuerySchema, billsQuerySchema, cancelBillSchema, customerIdParamsSchema, generateBillSchema,
  idParamsSchema, receiptQuerySchema,
} from "@milk/shared";
import { created, list, ok } from "../../kernel/ApiResponse.js";
import { defineRoute, type RouteDefinition } from "../../kernel/defineRoute.js";
import * as billing from "./billing.service.js";
import * as bills from "./bills.service.js";
import { receiptData, writeReceiptPdf } from "./receipt.js";

const audit = (user: { id: number }, requestId: string) => ({ actorId: user.id, requestId });

export const billRoutes: RouteDefinition[] = [
  defineRoute("get", "/bills", "bills:read")
    .describe("List bills (filter by customer, state incl. open/overdue, period, search)")
    .query(billsQuerySchema)
    .handle(async ({ query }) => {
      const result = await bills.list(query);
      return list("Bills", result.rows, result.pagination);
    }),

  defineRoute("post", "/bills/preview", "bills:write")
    .describe("Calculate a bill without saving (period suggested when left out)")
    .body(billPreviewSchema)
    .handle(async ({ body }) => ok("Bill preview", await billing.preview(body))),

  defineRoute("post", "/bills/generate", "bills:write")
    .describe("Create a bill and attach its entries in one transaction")
    .body(generateBillSchema)
    .handle(async ({ body, user, req }) => created("Bill created", await billing.generate(body, audit(user, req.requestId)))),

  defineRoute("get", "/bills/outstanding", "bills:read")
    .describe("Unpaid and part-paid bills (latest per customer), oldest due first")
    .query(billsQuerySchema)
    .handle(async ({ query }) => {
      const result = await bills.outstanding(query);
      return list("Outstanding bills", result.rows, result.pagination);
    }),

  defineRoute("get", "/bills/overdue", "bills:read")
    .describe("Open bills past their due date")
    .query(billsQuerySchema)
    .handle(async ({ query }) => {
      const result = await bills.overdue(query);
      return list("Overdue bills", result.rows, result.pagination);
    }),

  defineRoute("get", "/bills/summary", "bills:read")
    .describe("Billing totals by status for a period, plus open and overdue now")
    .query(billRangeQuerySchema)
    .handle(async ({ query }) => ok("Billing summary", await bills.summary(query))),

  defineRoute("get", "/bills/customer/:customerId", "bills:read")
    .describe("Bills of one customer")
    .params(customerIdParamsSchema)
    .query(billsQuerySchema.omit({ customer_id: true }))
    .handle(async ({ params, query }) => {
      const result = await bills.forCustomer(params.customerId, query);
      return list("Bills", result.rows, result.pagination);
    }),

  defineRoute("get", "/bills/:id", "bills:read")
    .describe("Bill details")
    .params(idParamsSchema)
    .handle(async ({ params }) => ok("Bill", await bills.get(params.id))),

  defineRoute("get", "/bills/:id/entries", "bills:read")
    .describe("Daily entries covered by the bill")
    .params(idParamsSchema)
    .handle(async ({ params }) => ok("Bill entries", await bills.entries(params.id))),

  defineRoute("get", "/bills/:id/payments", "bills:read")
    .describe("Payments linked to the bill (reversed ones flagged)")
    .params(idParamsSchema)
    .handle(async ({ params }) => ok("Bill payments", await bills.payments(params.id))),

  defineRoute("get", "/bills/:id/receipt", "bills:read")
    .describe("Bill as a PDF (default) or JSON (?format=json)")
    .params(idParamsSchema)
    .query(receiptQuerySchema)
    .handle(async ({ params, query, res }) => {
      const receipt = await receiptData(params.id);
      if (query.format === "json") return ok("Receipt", receipt);
      writeReceiptPdf(receipt, res);
      return undefined;
    }),

  defineRoute("post", "/bills/:id/cancel", "bills:cancel")
    .describe("Cancel a bill with no payments of its own (reason required, audited)")
    .params(idParamsSchema)
    .body(cancelBillSchema)
    .handle(async ({ params, body, user, req }) => ok("Bill cancelled", await billing.cancel(params.id, body, audit(user, req.requestId)))),
];
