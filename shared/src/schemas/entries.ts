import { z } from "zod";
import { ENTRY_STATUSES, FULFILLMENT_MODES, SESSIONS } from "../enums.js";
import { dateSchema, idSchema, listQueryShape, litresSchema, moneySchema, queryBoolean } from "./common.js";

const entryInputShape = {
  customer_id: idSchema,
  entry_date: dateSchema,
  session: z.enum(SESSIONS),
  /** Defaults to the plan's litres for the session. Forced to 0 when absent. */
  milk_quantity: litresSchema.optional(),
  status: z.enum(ENTRY_STATUSES).default("present"),
  /** Defaults from the plan (home delivery or pickup). */
  fulfillment_mode: z.enum(FULFILLMENT_MODES).optional(),
  /** Defaults to the plan's agreed price. */
  rate_at_time: moneySchema.optional(),
  /** Optional check value: rejected if it differs from round(quantity x rate, 2). */
  amount: moneySchema.optional(),
};

export const createEntrySchema = z.object(entryInputShape).strict();
export type CreateEntryInput = z.infer<typeof createEntrySchema>;

export const bulkEntriesSchema = z
  .object({ entries: z.array(createEntrySchema).min(1, "Add at least one entry").max(500, "Save at most 500 entries at once") })
  .strict();
export type BulkEntriesInput = z.infer<typeof bulkEntriesSchema>;

export const updateEntrySchema = z
  .object({
    milk_quantity: litresSchema.optional(),
    status: z.enum(ENTRY_STATUSES).optional(),
    fulfillment_mode: z.enum(FULFILLMENT_MODES).optional(),
    rate_at_time: moneySchema.optional(),
    amount: moneySchema.optional(),
  })
  .strict()
  .refine((value) => Object.values(value).some((item) => item !== undefined), { message: "Change at least one field" });
export type UpdateEntryInput = z.infer<typeof updateEntrySchema>;

export const entriesQuerySchema = z
  .object({
    ...listQueryShape,
    date: dateSchema.optional(),
    startDate: dateSchema.optional(),
    endDate: dateSchema.optional(),
    session: z.enum(SESSIONS).optional(),
    customer_id: idSchema.optional(),
    status: z.enum(ENTRY_STATUSES).optional(),
    fulfillment_mode: z.enum(FULFILLMENT_MODES).optional(),
    bill_id: idSchema.optional(),
    billed: queryBoolean.optional(),
    sortBy: z.enum(["entry_date", "customer", "amount"]).default("entry_date"),
    order: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict();
export type EntriesQuery = z.infer<typeof entriesQuerySchema>;

export const dateSessionQuerySchema = z
  .object({ date: dateSchema.optional(), session: z.enum(SESSIONS).optional() })
  .strict();
export type DateSessionQuery = z.infer<typeof dateSessionQuerySchema>;

export const registerQuerySchema = z.object({ date: dateSchema.optional(), session: z.enum(SESSIONS) }).strict();
export type RegisterQuery = z.infer<typeof registerQuerySchema>;

export const calendarQuerySchema = z.object({ startDate: dateSchema.optional(), endDate: dateSchema.optional() }).strict();
export type CalendarQuery = z.infer<typeof calendarQuerySchema>;

export const entrySchema = z.object({
  id: z.number().int(),
  customer_id: z.number().int(),
  customer_name: z.string(),
  entry_date: z.string(),
  session: z.enum(SESSIONS),
  milk_quantity: z.number(),
  status: z.enum(ENTRY_STATUSES),
  fulfillment_mode: z.enum(FULFILLMENT_MODES),
  rate_at_time: z.number(),
  amount: z.number(),
  delivered_by: z.number().int().nullable(),
  delivered_by_name: z.string().nullable(),
  delivered_at: z.string().nullable(),
  pickup_confirmed_at: z.string().nullable(),
  pickup_confirmed_by: z.number().int().nullable(),
  bill_id: z.number().int().nullable(),
});
export type Entry = z.infer<typeof entrySchema>;

export const registerRowSchema = z.object({
  customer_id: z.number().int(),
  customer_name: z.string(),
  whatsapp_no: z.string(),
  address: z.string(),
  plan_id: z.number().int(),
  planned_qty: z.number(),
  rate: z.number(),
  is_home_delivery: z.boolean(),
  entry: entrySchema.nullable(),
});
export type RegisterRow = z.infer<typeof registerRowSchema>;

export const registerSchema = z.object({
  date: z.string(),
  session: z.enum(SESSIONS),
  rows: z.array(registerRowSchema),
});
export type Register = z.infer<typeof registerSchema>;

const sessionTotalsSchema = z.object({
  entries: z.number().int(),
  present: z.number().int(),
  absent: z.number().int(),
  litres: z.number(),
  amount: z.number(),
  home_delivery_litres: z.number(),
  pickup_litres: z.number(),
});

export const entrySummarySchema = z.object({
  date: z.string(),
  session: z.enum(SESSIONS).nullable(),
  totals: sessionTotalsSchema,
  by_session: z.object({ morning: sessionTotalsSchema, evening: sessionTotalsSchema }),
  missing: z.number().int(),
});
export type EntrySummary = z.infer<typeof entrySummarySchema>;

export const missingEntrySchema = z.object({
  customer_id: z.number().int(),
  customer_name: z.string(),
  address: z.string(),
  session: z.enum(SESSIONS),
  planned_qty: z.number(),
  is_home_delivery: z.boolean(),
});
export type MissingEntry = z.infer<typeof missingEntrySchema>;

const calendarCellSchema = z.object({
  id: z.number().int(),
  quantity: z.number(),
  status: z.enum(ENTRY_STATUSES),
  amount: z.number(),
});

export const customerCalendarSchema = z.object({
  customer_id: z.number().int(),
  start_date: z.string(),
  end_date: z.string(),
  days: z.array(
    z.object({
      date: z.string(),
      morning: calendarCellSchema.nullable(),
      evening: calendarCellSchema.nullable(),
      litres: z.number(),
      amount: z.number(),
    }),
  ),
  totals: z.object({
    litres: z.number(),
    amount: z.number(),
    days_with_milk: z.number().int(),
    present_sessions: z.number().int(),
    absent_sessions: z.number().int(),
  }),
});
export type CustomerCalendar = z.infer<typeof customerCalendarSchema>;
