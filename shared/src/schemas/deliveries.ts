import { z } from "zod";
import { ENTRY_STATUSES, FULFILLMENT_MODES, SESSIONS } from "../enums.js";
import { dateSchema, idSchema, listQueryShape } from "./common.js";
import { entrySchema } from "./entries.js";

export const entryIdParamsSchema = z.object({ entryId: idSchema }).strict();
export const employeeIdParamsSchema = z.object({ employeeId: idSchema }).strict();

export const deliveriesQuerySchema = z
  .object({
    ...listQueryShape,
    date: dateSchema.optional(),
    startDate: dateSchema.optional(),
    endDate: dateSchema.optional(),
    session: z.enum(SESSIONS).optional(),
    employee_id: idSchema.optional(),
    fulfillment_mode: z.enum(FULFILLMENT_MODES).default("home_delivery"),
    status: z.enum(ENTRY_STATUSES).optional(),
    state: z.enum(["pending", "done"]).optional(),
    order: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict();
export type DeliveriesQuery = z.infer<typeof deliveriesQuerySchema>;

export const deliveryDayQuerySchema = z
  .object({ date: dateSchema.optional(), session: z.enum(SESSIONS).optional() })
  .strict();
export type DeliveryDayQuery = z.infer<typeof deliveryDayQuerySchema>;

export const completeDeliverySchema = z.object({ delivered_by: idSchema.optional() }).strict();
export type CompleteDeliveryInput = z.infer<typeof completeDeliverySchema>;

export const deliverySchema = entrySchema.extend({
  address: z.string(),
  whatsapp_no: z.string(),
  state: z.enum(["pending", "done"]),
});
export type Delivery = z.infer<typeof deliverySchema>;

const sessionDeliveryTotals = z.object({
  pending: z.number().int(),
  done: z.number().int(),
  litres_pending: z.number(),
  litres_done: z.number(),
});

export const deliverySummarySchema = z.object({
  date: z.string(),
  home_delivery: z.object({ morning: sessionDeliveryTotals, evening: sessionDeliveryTotals }),
  pickup: z.object({ morning: sessionDeliveryTotals, evening: sessionDeliveryTotals }),
});
export type DeliverySummary = z.infer<typeof deliverySummarySchema>;
