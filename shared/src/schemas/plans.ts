import { z } from "zod";
import { PLAN_MODELS } from "../enums.js";
import { dateSchema, idSchema, listQueryShape, litresSchema, moneySchema } from "./common.js";

const planFields = {
  morning_qty: litresSchema,
  evening_qty: litresSchema,
  price_agreed: moneySchema,
  default_price: moneySchema.optional(),
  is_home_delivery: z.boolean(),
  delivery_charge_per_day: moneySchema.default(0),
  model: z.enum(PLAN_MODELS),
  start_date: dateSchema,
  end_date: dateSchema.nullable().optional(),
};

export interface PlanRuleInput {
  morning_qty?: number | undefined;
  evening_qty?: number | undefined;
  is_home_delivery?: boolean | undefined;
  delivery_charge_per_day?: number | undefined;
  model?: string | undefined;
  start_date?: string | undefined;
  end_date?: string | null | undefined;
}

/** Plan rules shared by the forms and the API: end after start, pickup has no delivery charge, regular plans need milk. */
export function planRuleIssues(value: PlanRuleInput): { path: string; message: string }[] {
  const issues: { path: string; message: string }[] = [];
  if (value.end_date && value.start_date && value.end_date < value.start_date) {
    issues.push({ path: "end_date", message: "The end date must be on or after the start date" });
  }
  if (value.is_home_delivery === false && (value.delivery_charge_per_day ?? 0) > 0) {
    issues.push({ path: "delivery_charge_per_day", message: "Pickup customers have no delivery charge" });
  }
  const total = (value.morning_qty ?? 0) + (value.evening_qty ?? 0);
  if (value.model && value.model !== "occasionally" && value.morning_qty !== undefined && value.evening_qty !== undefined && total <= 0) {
    issues.push({ path: "morning_qty", message: "Enter the morning or evening litres (or choose 'Occasionally')" });
  }
  return issues;
}

function checkPlanRules(value: PlanRuleInput, ctx: z.RefinementCtx): void {
  for (const issue of planRuleIssues(value)) ctx.addIssue({ code: "custom", path: [issue.path], message: issue.message });
}

/** A plan without its customer (used inside "new customer"). */
export const planInputSchema = z.object(planFields).strict().superRefine(checkPlanRules);
export type PlanInput = z.infer<typeof planInputSchema>;

export const createPlanSchema = z
  .object({
    ...planFields,
    customer_id: idSchema,
    /** Ends the customer's current plan the day before start_date ("change plan from this date"). */
    close_previous: z.boolean().default(false),
  })
  .strict()
  .superRefine(checkPlanRules);
export type CreatePlanInput = z.infer<typeof createPlanSchema>;

export const updatePlanSchema = z
  .object({
    morning_qty: litresSchema.optional(),
    evening_qty: litresSchema.optional(),
    price_agreed: moneySchema.optional(),
    default_price: moneySchema.optional(),
    is_home_delivery: z.boolean().optional(),
    delivery_charge_per_day: moneySchema.optional(),
    model: z.enum(PLAN_MODELS).optional(),
    start_date: dateSchema.optional(),
    end_date: dateSchema.nullable().optional(),
  })
  .strict()
  .refine((value) => Object.values(value).some((item) => item !== undefined), { message: "Change at least one field" });
export type UpdatePlanInput = z.infer<typeof updatePlanSchema>;

export const closePlanSchema = z.object({ end_date: dateSchema.optional() }).strict();
export type ClosePlanInput = z.infer<typeof closePlanSchema>;

export const plansQuerySchema = z
  .object({
    ...listQueryShape,
    customer_id: idSchema.optional(),
    model: z.enum(PLAN_MODELS).optional(),
    activeOn: dateSchema.optional(),
    startDate: dateSchema.optional(),
    endDate: dateSchema.optional(),
    order: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict();
export type PlansQuery = z.infer<typeof plansQuerySchema>;

export const activePlansQuerySchema = z
  .object({ ...listQueryShape, date: dateSchema.optional(), search: z.string().trim().max(100).optional() })
  .strict();
export type ActivePlansQuery = z.infer<typeof activePlansQuerySchema>;

export const customerIdParamsSchema = z.object({ customerId: idSchema }).strict();

export const planSchema = z.object({
  id: z.number().int(),
  customer_id: z.number().int(),
  customer_name: z.string(),
  morning_qty: z.number(),
  evening_qty: z.number(),
  price_agreed: z.number(),
  default_price: z.number(),
  is_home_delivery: z.boolean(),
  delivery_charge_per_day: z.number(),
  model: z.enum(PLAN_MODELS),
  start_date: z.string(),
  end_date: z.string().nullable(),
  is_active_today: z.boolean(),
  entry_count: z.number().int(),
});
export type Plan = z.infer<typeof planSchema>;
