import { z } from "zod";
import { HEALTH_STATUSES, SESSIONS } from "../enums.js";
import { dateSchema, idSchema, kilogramsSchema, listQueryShape, litresSchema, moneySchema, textSchema } from "./common.js";

// ---------- Health ----------

const optionalText = (max: number) => z.string().trim().max(max).optional();

export const createHealthRecordSchema = z
  .object({
    cow_id: idSchema,
    checked_on: dateSchema,
    health_status: z.enum(HEALTH_STATUSES),
    problem: optionalText(1000),
    treatment: optionalText(1000),
    vet_id: idSchema.optional(),
    cost: moneySchema.optional(),
    next_checkup: dateSchema.optional(),
  })
  .strict()
  .refine((v) => !v.next_checkup || v.next_checkup >= v.checked_on, { path: ["next_checkup"], message: "The next checkup must be after this one" });
export type CreateHealthRecordInput = z.infer<typeof createHealthRecordSchema>;

export const updateHealthRecordSchema = z
  .object({
    checked_on: dateSchema.optional(),
    health_status: z.enum(HEALTH_STATUSES).optional(),
    problem: z.string().trim().max(1000).nullable().optional(),
    treatment: z.string().trim().max(1000).nullable().optional(),
    vet_id: idSchema.nullable().optional(),
    cost: moneySchema.nullable().optional(),
    next_checkup: dateSchema.nullable().optional(),
  })
  .strict()
  .refine((value) => Object.values(value).some((item) => item !== undefined), { message: "Change at least one field" });
export type UpdateHealthRecordInput = z.infer<typeof updateHealthRecordSchema>;

export const healthQuerySchema = z
  .object({
    ...listQueryShape,
    cow_id: idSchema.optional(),
    vet_id: idSchema.optional(),
    health_status: z.enum(HEALTH_STATUSES).optional(),
    checked_on: dateSchema.optional(),
    next_checkup: dateSchema.optional(),
    startDate: dateSchema.optional(),
    endDate: dateSchema.optional(),
    order: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict();
export type HealthQuery = z.infer<typeof healthQuerySchema>;

export const upcomingCheckupsQuerySchema = z
  .object({ startDate: dateSchema.optional(), endDate: dateSchema.optional() })
  .strict();

export const healthRecordSchema = z.object({
  id: z.number().int(),
  cow_id: z.number().int(),
  cow_name: z.string(),
  checked_on: z.string(),
  health_status: z.enum(HEALTH_STATUSES),
  problem: z.string().nullable(),
  treatment: z.string().nullable(),
  vet_id: z.number().int().nullable(),
  vet_name: z.string().nullable(),
  cost: z.number().nullable(),
  next_checkup: z.string().nullable(),
  /** True when the next checkup date has passed and no newer check was recorded. */
  checkup_overdue: z.boolean(),
});
export type HealthRecord = z.infer<typeof healthRecordSchema>;

// ---------- Feed ----------

export const createFeedRecordSchema = z
  .object({
    /** Leave out for feed given to the whole herd. */
    cow_id: idSchema.optional(),
    feed_date: dateSchema,
    feed_type: textSchema("the feed type", 100),
    quantity_kg: kilogramsSchema,
    cost: moneySchema.optional(),
  })
  .strict();
export type CreateFeedRecordInput = z.infer<typeof createFeedRecordSchema>;

export const updateFeedRecordSchema = z
  .object({
    cow_id: idSchema.nullable().optional(),
    feed_date: dateSchema.optional(),
    feed_type: textSchema("the feed type", 100).optional(),
    quantity_kg: kilogramsSchema.optional(),
    cost: moneySchema.nullable().optional(),
  })
  .strict()
  .refine((value) => Object.values(value).some((item) => item !== undefined), { message: "Change at least one field" });
export type UpdateFeedRecordInput = z.infer<typeof updateFeedRecordSchema>;

export const feedQuerySchema = z
  .object({
    ...listQueryShape,
    cow_id: idSchema.optional(),
    herd: z.enum(["true", "false"]).transform((v) => v === "true").optional(),
    feed_date: dateSchema.optional(),
    startDate: dateSchema.optional(),
    endDate: dateSchema.optional(),
    feed_type: z.string().trim().max(100).optional(),
    recorded_by: idSchema.optional(),
    order: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict();
export type FeedQuery = z.infer<typeof feedQuerySchema>;

export const feedRecordSchema = z.object({
  id: z.number().int(),
  cow_id: z.number().int().nullable(),
  cow_name: z.string().nullable(),
  feed_date: z.string(),
  feed_type: z.string(),
  quantity_kg: z.number(),
  cost: z.number().nullable(),
  recorded_by: z.number().int().nullable(),
  recorded_by_name: z.string().nullable(),
});
export type FeedRecord = z.infer<typeof feedRecordSchema>;

export const feedDailySummarySchema = z.object({
  start_date: z.string(),
  end_date: z.string(),
  days: z.array(z.object({ date: z.string(), quantity_kg: z.number(), cost: z.number(), records: z.number().int() })),
});
export type FeedDailySummary = z.infer<typeof feedDailySummarySchema>;

export const feedCostSummarySchema = z.object({
  start_date: z.string(),
  end_date: z.string(),
  basis: z.string(),
  total_cost: z.number(),
  total_kg: z.number(),
  by_type: z.array(z.object({ feed_type: z.string(), quantity_kg: z.number(), cost: z.number() })),
  by_cow: z.array(z.object({ cow_id: z.number().int().nullable(), cow_name: z.string(), quantity_kg: z.number(), cost: z.number() })),
});
export type FeedCostSummary = z.infer<typeof feedCostSummarySchema>;

// ---------- Daily stock ----------


export const createStockSchema = z
  .object({
    stock_date: dateSchema,
    session: z.enum(SESSIONS),
    /** Left out: calculated from the cows' milk records for that session. */
    milk_produced: litresSchema.optional(),
    /** Left out: calculated from present daily entries (milk given to customers). */
    milk_sold: litresSchema.optional(),
    milk_wasted: litresSchema.default(0),
    note: z.string().trim().max(500).optional(),
  })
  .strict();
export type CreateStockInput = z.infer<typeof createStockSchema>;

export const updateStockSchema = z
  .object({
    milk_produced: litresSchema.optional(),
    milk_sold: litresSchema.optional(),
    milk_wasted: litresSchema.optional(),
    note: z.string().trim().max(500).nullable().optional(),
    /** Replace produced and sold with the figures from milk records and daily entries. */
    use_recorded_figures: z.boolean().optional(),
  })
  .strict()
  .refine((value) => Object.values(value).some((item) => item !== undefined), { message: "Change at least one field" });
export type UpdateStockInput = z.infer<typeof updateStockSchema>;

export const stockQuerySchema = z
  .object({
    ...listQueryShape,
    stock_date: dateSchema.optional(),
    startDate: dateSchema.optional(),
    endDate: dateSchema.optional(),
    session: z.enum(SESSIONS).optional(),
    recorded_by: idSchema.optional(),
    order: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict();
export type StockQuery = z.infer<typeof stockQuerySchema>;

export const stockSchema = z.object({
  id: z.number().int(),
  stock_date: z.string(),
  session: z.enum(SESSIONS),
  milk_produced: z.number(),
  milk_sold: z.number(),
  milk_wasted: z.number(),
  /** produced - sold - wasted (litres sent elsewhere, e.g. the collection centre). */
  remaining: z.number(),
  note: z.string().nullable(),
  recorded_by: z.number().int().nullable(),
  recorded_by_name: z.string().nullable(),
});
export type Stock = z.infer<typeof stockSchema>;

const sourceTotals = z.object({ produced: z.number(), sold: z.number() });

export const stockDaySchema = z.object({
  date: z.string(),
  morning: z.object({ stock: stockSchema.nullable(), recorded: sourceTotals }),
  evening: z.object({ stock: stockSchema.nullable(), recorded: sourceTotals }),
});
export type StockDay = z.infer<typeof stockDaySchema>;

export const stockMonthlySchema = z.object({
  month: z.string(),
  produced: z.number(),
  sold: z.number(),
  wasted: z.number(),
  remaining: z.number(),
  days: z.array(z.object({ date: z.string(), produced: z.number(), sold: z.number(), wasted: z.number(), remaining: z.number() })),
});
export type StockMonthly = z.infer<typeof stockMonthlySchema>;

export const reconciliationSchema = z.object({
  start_date: z.string(),
  end_date: z.string(),
  basis: z.string(),
  rows: z.array(
    z.object({
      date: z.string(),
      session: z.enum(SESSIONS),
      stock_id: z.number().int().nullable(),
      stored: z.object({ produced: z.number(), sold: z.number(), wasted: z.number() }).nullable(),
      recorded: sourceTotals,
      expected_remaining: z.number().nullable(),
      issues: z.array(z.enum(["no_stock_row", "produced_differs", "sold_differs", "negative_remaining"])),
    }),
  ),
  problem_count: z.number().int(),
});
export type Reconciliation = z.infer<typeof reconciliationSchema>;
