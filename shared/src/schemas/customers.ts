import { z } from "zod";
import { PLAN_MODELS } from "../enums.js";
import { dateSchema, indianMobileSchema, listQueryShape, queryBoolean, textSchema } from "./common.js";
import { planInputSchema, planSchema } from "./plans.js";

export const createCustomerSchema = z
  .object({
    name: textSchema("the customer's name", 100),
    whatsapp_no: indianMobileSchema,
    address: textSchema("the address", 500),
    is_active: z.boolean().default(true),
    /** Optional first milk plan, saved in the same transaction. */
    plan: planInputSchema.optional(),
  })
  .strict();
export type CreateCustomerInput = z.infer<typeof createCustomerSchema>;

export const updateCustomerSchema = z
  .object({
    name: textSchema("the customer's name", 100).optional(),
    whatsapp_no: indianMobileSchema.optional(),
    address: textSchema("the address", 500).optional(),
  })
  .strict()
  .refine((value) => Object.values(value).some((item) => item !== undefined), { message: "Change at least one field" });
export type UpdateCustomerInput = z.infer<typeof updateCustomerSchema>;

export const customerStatusSchema = z.object({ is_active: z.boolean() }).strict();
export type CustomerStatusInput = z.infer<typeof customerStatusSchema>;

export const customersQuerySchema = z
  .object({
    ...listQueryShape,
    search: z.string().trim().max(100).optional(),
    is_active: queryBoolean.optional(),
    delivery: z.enum(["home_delivery", "pickup"]).optional(),
    model: z.enum(PLAN_MODELS).optional(),
    sortBy: z.enum(["name", "created_at", "id"]).default("name"),
  })
  .strict();
export type CustomersQuery = z.infer<typeof customersQuerySchema>;

export const customerSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  whatsapp_no: z.string(),
  address: z.string(),
  is_active: z.boolean(),
  created_at: z.string(),
  active_plan: planSchema.nullable(),
});
export type Customer = z.infer<typeof customerSchema>;

/** Date range filter used by customer sub-resources (entries, bills, payments, ledger). */
export const customerRangeQuerySchema = z
  .object({
    ...listQueryShape,
    startDate: dateSchema.optional(),
    endDate: dateSchema.optional(),
  })
  .strict();
export type CustomerRangeQuery = z.infer<typeof customerRangeQuerySchema>;

export const ledgerQuerySchema = z.object({ startDate: dateSchema.optional(), endDate: dateSchema.optional() }).strict();

export const ledgerRowSchema = z.object({
  date: z.string(),
  kind: z.enum(["opening", "bill", "payment"]),
  description: z.string(),
  reference: z.string().nullable(),
  debit: z.number(),
  credit: z.number(),
  balance: z.number(),
});
export type LedgerRow = z.infer<typeof ledgerRowSchema>;

export const ledgerSchema = z.object({
  customer_id: z.number().int(),
  start_date: z.string().nullable(),
  end_date: z.string().nullable(),
  opening_balance: z.number(),
  rows: z.array(ledgerRowSchema),
  closing_balance: z.number(),
  unbilled: z.object({ entries: z.number().int(), litres: z.number(), amount: z.number() }),
  basis: z.string(),
});
export type Ledger = z.infer<typeof ledgerSchema>;
