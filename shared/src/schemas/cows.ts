import { z } from "zod";
import { COW_STATUSES, HEALTH_STATUSES, SESSIONS } from "../enums.js";
import { dateSchema, listQueryShape, moneySchema, textSchema } from "./common.js";

export const createCowSchema = z
  .object({
    name: textSchema("the cow's name", 100),
    breed: textSchema("the breed", 100),
    date_of_birth: dateSchema,
    purchase_date: dateSchema,
    purchase_price: moneySchema,
    status: z.enum(["active", "dry"]).default("active"),
  })
  .strict()
  .refine((v) => v.purchase_date >= v.date_of_birth, { path: ["purchase_date"], message: "Bought before it was born? Check the dates" });
export type CreateCowInput = z.infer<typeof createCowSchema>;

export const updateCowSchema = z
  .object({
    name: textSchema("the cow's name", 100).optional(),
    breed: textSchema("the breed", 100).optional(),
    date_of_birth: dateSchema.optional(),
    purchase_date: dateSchema.optional(),
    purchase_price: moneySchema.optional(),
  })
  .strict()
  .refine((value) => Object.values(value).some((item) => item !== undefined), { message: "Change at least one field" });
export type UpdateCowInput = z.infer<typeof updateCowSchema>;

export const cowStatusSchema = z.object({ status: z.enum(COW_STATUSES), note: z.string().trim().max(300).optional() }).strict();
export type CowStatusInput = z.infer<typeof cowStatusSchema>;

export const cowsQuerySchema = z
  .object({
    ...listQueryShape,
    status: z.enum(COW_STATUSES).optional(),
    /** "herd" = active and dry (cows still on the farm). */
    group: z.enum(["herd", "all"]).optional(),
    breed: z.string().trim().max(100).optional(),
    search: z.string().trim().max(100).optional(),
    sortBy: z.enum(["name", "purchase_date", "id"]).default("name"),
  })
  .strict();
export type CowsQuery = z.infer<typeof cowsQuerySchema>;

export const cowSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  breed: z.string(),
  date_of_birth: z.string(),
  purchase_date: z.string(),
  purchase_price: z.number(),
  status: z.enum(COW_STATUSES),
  /** Average litres per day over the last 30 days with records. */
  avg_daily_litres: z.number(),
  last_milk_date: z.string().nullable(),
  health_status: z.enum(HEALTH_STATUSES).nullable(),
  next_checkup: z.string().nullable(),
});
export type Cow = z.infer<typeof cowSchema>;

export const cowStatusSummarySchema = z.object({
  active: z.number().int(),
  dry: z.number().int(),
  sold: z.number().int(),
  dead: z.number().int(),
  in_herd: z.number().int(),
  sick_now: z.number().int(),
});
export type CowStatusSummary = z.infer<typeof cowStatusSummarySchema>;

export const productionQuerySchema = z.object({ startDate: dateSchema.optional(), endDate: dateSchema.optional() }).strict();

export const productionSummarySchema = z.object({
  cow_id: z.number().int(),
  start_date: z.string(),
  end_date: z.string(),
  total_litres: z.number(),
  recorded_days: z.number().int(),
  average_per_day: z.number(),
  average_per_session: z.object({ morning: z.number(), evening: z.number() }),
  best_day: z.object({ date: z.string(), litres: z.number() }).nullable(),
  no_milk_sessions: z.number().int(),
  last_7_days: z.number(),
  previous_7_days: z.number(),
  days: z.array(
    z.object({
      date: z.string(),
      morning: z.number().nullable(),
      evening: z.number().nullable(),
      litres: z.number(),
      no_milk_reason: z.string().nullable(),
    }),
  ),
});
export type ProductionSummary = z.infer<typeof productionSummarySchema>;

export const cowIdParamsSchema = z.object({ cowId: z.coerce.number().int().positive() }).strict();
export const sessionParamsSchema = z.object({ session: z.enum(SESSIONS) }).strict();
