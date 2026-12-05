import { billIdParamsSchema, idParamsSchema, messagesQuerySchema, paymentIdParamsSchema } from "@milk/shared";
import { z } from "zod";
import { ApiError } from "../../kernel/ApiError.js";
import { created, list, ok } from "../../kernel/ApiResponse.js";
import { definePublicRoute, defineRoute, type RouteDefinition } from "../../kernel/defineRoute.js";
import { messageLimiter } from "../../middlewares/rateLimit.js";
import * as messages from "./messages.service.js";
import { handleStatusPayload, validSignature, verifySubscription } from "./webhook.js";

const verifyQuerySchema = z.object({
  "hub.mode": z.string().optional(),
  "hub.verify_token": z.string().optional(),
  "hub.challenge": z.string().max(200).optional(),
});

export const messageRoutes: RouteDefinition[] = [
  defineRoute("get", "/messages", "messages:read")
    .describe("List message logs")
    .query(messagesQuerySchema)
    .handle(async ({ query }) => {
      const result = await messages.list(query);
      return list("Messages", result.rows, result.pagination);
    }),

  defineRoute("get", "/messages/:id", "messages:read")
    .describe("Message status and provider details")
    .params(idParamsSchema)
    .handle(async ({ params }) => ok("Message", await messages.get(params.id))),

  defineRoute("post", "/messages/bills/:billId/send", "messages:write")
    .describe("Send a bill to the customer on WhatsApp")
    .use(messageLimiter)
    .params(billIdParamsSchema)
    .handle(async ({ params, user }) => created("Bill message sent", await messages.sendBill(params.billId, user))),

  defineRoute("post", "/messages/bills/:billId/remind", "messages:write")
    .describe("Send an overdue reminder (one per bill per cooldown period)")
    .use(messageLimiter)
    .params(billIdParamsSchema)
    .handle(async ({ params, user }) => created("Reminder sent", await messages.remind(params.billId, user))),

  defineRoute("post", "/messages/payments/:paymentId/receipt", "messages:write")
    .describe("Send a payment receipt")
    .use(messageLimiter)
    .params(paymentIdParamsSchema)
    .handle(async ({ params, user }) => created("Receipt sent", await messages.sendReceipt(params.paymentId, user))),

  defineRoute("post", "/messages/:id/retry", "messages:write")
    .describe("Send a failed message again")
    .use(messageLimiter)
    .params(idParamsSchema)
    .handle(async ({ params }) => ok("Message sent again", await messages.retry(params.id))),

  definePublicRoute("get", "/webhooks/whatsapp")
    .describe("WhatsApp webhook verification (hub.challenge)")
    .query(verifyQuerySchema)
    .handle(({ query, res }) => {
      if (!verifySubscription(query["hub.mode"], query["hub.verify_token"])) throw ApiError.forbidden("Verification failed");
      res.status(200).type("text/plain").send(query["hub.challenge"] ?? "");
    }),

  definePublicRoute("post", "/webhooks/whatsapp")
    .describe("WhatsApp delivery status callbacks (signed, repeat-safe)")
    .handle(async ({ req }) => {
      if (!validSignature(req.rawBody, req.get("x-hub-signature-256"))) throw ApiError.unauthorized("Invalid webhook signature");
      return ok("Received", await handleStatusPayload(req.body));
    }),
];
