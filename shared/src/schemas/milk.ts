import { z } from "zod";
import { COW_STATUSES, SESSIONS } from "../enums.js";
import { dateSchema, idSchema, listQueryShape, litresSchema } from "./common.js";

const reasonSchema = z.string().trim().max(255);

const recordShape = {
  cow_id: idSchema,
  record_date: dateSchema,
  session: z.enum(SESSIONS),
  quantity_liters: litresSchema,
  no_milk_reason: reasonSchema.optional(),
};

/** 0 litres needs a reason (dry, sick, calf fed...). */
function needsReason(value: { quantity_liters: number; no_milk_reason?: string | undefined }, ctx: z.RefinementCtx) {
  if (value.quantity_liters === 0 && !value.no_milk_reason) {
    ctx.addIssue({ code: "custom", path: ["no_milk_reason"], message: "Say why there was no milk" });
  }
}

export const createMilkRecordSchema = z.object(recordShape).strict().superRefine(needsReason);
export type CreateMilkRecordInput = z.infer<typeof createMilkRecordSchema>;

export const bulkMilkRecordsSchema = z
  .object({ records: z.array(createMilkRecordSchema).min(1, "Add at least one record").max(300, "Save at most 300 records at once") })
  .strict();
export type BulkMilkRecordsInput = z.infer<typeof bulkMilkRecordsSchema>;

export const updateMilkRecordSchema = z
  .object({ quantity_liters: litresSchema.optional(), no_milk_reason: reasonSchema.nullable().optional() })
  .strict()
  .refine((value) => value.quantity_liters !== undefined || value.no_milk_reason !== undefined, { message: "Change at least one field" });
export type UpdateMilkRecordInput = z.infer<typeof updateMilkRecordSchema>;

export const milkRecordsQuerySchema = z
  .object({
    ...listQueryShape,
    cow_id: idSchema.optional(),
    record_date: dateSchema.optional(),
    startDate: dateSchema.optional(),
    endDate: dateSchema.optional(),
    session: z.enum(SESSIONS).optional(),
    recorded_by: idSchema.optional(),
    order: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict();
export type MilkRecordsQuery = z.infer<typeof milkRecordsQuerySchema>;

export const milkRecordSchema = z.object({
  id: z.number().int(),
  cow_id: z.number().int(),
  cow_name: z.string(),
  record_date: z.string(),
  session: z.enum(SESSIONS),
  quantity_liters: z.number(),
  no_milk_reason: z.string().nullable(),
  recorded_by: z.number().int().nullable(),
  recorded_by_name: z.string().nullable(),
  recorded_at: z.string(),
});
export type MilkRecord = z.infer<typeof milkRecordSchema>;

export const milkSheetQuerySchema = z.object({ date: dateSchema.optional(), session: z.enum(SESSIONS) }).strict();

export const milkSheetSchema = z.object({
  date: z.string(),
  session: z.enum(SESSIONS),
  rows: z.array(
    z.object({
      cow_id: z.number().int(),
      cow_name: z.string(),
      breed: z.string(),
      status: z.enum(COW_STATUSES),
      /** The cow's last litres for this session, to pre-fill the grid. */
      suggested_qty: z.number(),
      record: milkRecordSchema.nullable(),
    }),
  ),
});
export type MilkSheet = z.infer<typeof milkSheetSchema>;

export const dayQuerySchema = z.object({ date: dateSchema.optional() }).strict();
export const monthQuerySchema = z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use YYYY-MM").optional() }).strict();
export const rangeQuerySchema = z.object({ startDate: dateSchema.optional(), endDate: dateSchema.optional() }).strict();

const sessionTotals = z.object({ litres: z.number(), cows: z.number().int(), no_milk: z.number().int() });

export const dailyMilkSummarySchema = z.object({
  date: z.string(),
  morning: sessionTotals,
  evening: sessionTotals,
  total_litres: z.number(),
  cows_in_herd: z.number().int(),
});
export type DailyMilkSummary = z.infer<typeof dailyMilkSummarySchema>;

export const monthlyMilkSummarySchema = z.object({
  month: z.string(),
  total_litres: z.number(),
  average_per_day: z.number(),
  days: z.array(z.object({ date: z.string(), morning: z.number(), evening: z.number(), litres: z.number() })),
});
export type MonthlyMilkSummary = z.infer<typeof monthlyMilkSummarySchema>;

export const cowRankingSchema = z.object({
  start_date: z.string(),
  end_date: z.string(),
  cows: z.array(
    z.object({
      rank: z.number().int(),
      cow_id: z.number().int(),
      cow_name: z.string(),
      status: z.enum(COW_STATUSES),
      litres: z.number(),
      recorded_days: z.number().int(),
      average_per_day: z.number(),
    }),
  ),
});
export type CowRanking = z.infer<typeof cowRankingSchema>;
