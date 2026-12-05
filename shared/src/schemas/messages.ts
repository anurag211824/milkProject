import { z } from "zod";
import { MESSAGE_STATUSES, MESSAGE_TYPES } from "../enums.js";
import { dateSchema, idSchema, listQueryShape } from "./common.js";

export const messageSchema = z.object({
  id: z.number().int(),
  customer_id: z.number().int(),
  customer_name: z.string(),
  bill_id: z.number().int().nullable(),
  bill_number: z.string().nullable(),
  payment_id: z.number().int().nullable(),
  type: z.enum(MESSAGE_TYPES),
  phone: z.string(),
  status: z.enum(MESSAGE_STATUSES),
  provider_message_id: z.string().nullable(),
  error_message: z.string().nullable(),
  sent_by: z.number().int().nullable(),
  sent_by_name: z.string().nullable(),
  created_at: z.string(),
  sent_at: z.string().nullable(),
});
export type MessageLog = z.infer<typeof messageSchema>;

export const messagesQuerySchema = z
  .object({
    ...listQueryShape,
    status: z.enum(MESSAGE_STATUSES).optional(),
    type: z.enum(MESSAGE_TYPES).optional(),
    customer_id: idSchema.optional(),
    bill_id: idSchema.optional(),
    startDate: dateSchema.optional(),
    endDate: dateSchema.optional(),
    order: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict();
export type MessagesQuery = z.infer<typeof messagesQuerySchema>;

export const billIdParamsSchema = z.object({ billId: idSchema }).strict();
export const paymentIdParamsSchema = z.object({ paymentId: idSchema }).strict();
