import { z } from "zod";
import { BILL_STATUSES, PAYMENT_MODES } from "../enums.js";
import { dateSchema, idSchema, listQueryShape, positiveMoneySchema, queryBoolean, textSchema } from "./common.js";

// ---------- Bills ----------

/** Preview: dates are optional; the server suggests the next period (after the last bill, up to today). */
export const billPreviewSchema = z
  .object({ customer_id: idSchema, start_date: dateSchema.optional(), end_date: dateSchema.optional() })
  .strict()
  .refine((v) => !v.start_date || !v.end_date || v.end_date >= v.start_date, { path: ["end_date"], message: "The end date must be on or after the start date" });
export type BillPreviewInput = z.infer<typeof billPreviewSchema>;

export const generateBillSchema = z
  .object({ customer_id: idSchema, start_date: dateSchema, end_date: dateSchema })
  .strict()
  .refine((v) => v.end_date >= v.start_date, { path: ["end_date"], message: "The end date must be on or after the start date" });
export type GenerateBillInput = z.infer<typeof generateBillSchema>;

export const cancelBillSchema = z.object({ reason: textSchema("a reason", 500) }).strict();
export type CancelBillInput = z.infer<typeof cancelBillSchema>;

export const BILL_STATES = ["open", "overdue", ...BILL_STATUSES] as const;

export const billsQuerySchema = z
  .object({
    ...listQueryShape,
    customer_id: idSchema.optional(),
    bill_status: z.enum(BILL_STATES).optional(),
    search: z.string().trim().max(100).optional(),
    startDate: dateSchema.optional(),
    endDate: dateSchema.optional(),
    dueBefore: dateSchema.optional(),
    order: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict();
export type BillsQuery = z.infer<typeof billsQuerySchema>;

export const billRangeQuerySchema = z.object({ startDate: dateSchema.optional(), endDate: dateSchema.optional() }).strict();
export type BillRangeQuery = z.infer<typeof billRangeQuerySchema>;

export const receiptQuerySchema = z.object({ format: z.enum(["pdf", "json"]).default("pdf") }).strict();

export const billSchema = z.object({
  id: z.number().int(),
  customer_id: z.number().int(),
  customer_name: z.string(),
  bill_number: z.string(),
  start_date: z.string(),
  end_date: z.string(),
  total_milk: z.number(),
  milk_charge: z.number(),
  delivery_charge: z.number(),
  previous_balance: z.number(),
  total_charge: z.number(),
  amount_paid: z.number(),
  outstanding: z.number(),
  due_date: z.string(),
  bill_status: z.enum(BILL_STATUSES),
  /** Computed: due date passed and not fully paid (never stored). */
  is_overdue: z.boolean(),
  /** Computed: a later bill carried this balance forward, so pay the latest bill instead. */
  is_superseded: z.boolean(),
  generated_at: z.string(),
});
export type Bill = z.infer<typeof billSchema>;

export const billWarningSchema = z.object({
  kind: z.enum(["missing_entries", "older_unbilled", "no_plan_days"]),
  message: z.string(),
});

export const billPreviewResultSchema = z.object({
  customer_id: z.number().int(),
  customer_name: z.string(),
  start_date: z.string(),
  end_date: z.string(),
  total_milk: z.number(),
  milk_charge: z.number(),
  delivery_days: z.number().int(),
  delivery_charge: z.number(),
  previous_balance: z.number(),
  previous_bill_number: z.string().nullable(),
  total_charge: z.number(),
  advances_to_apply: z.number(),
  due_date: z.string(),
  present_entries: z.number().int(),
  absent_entries: z.number().int(),
  warnings: z.array(billWarningSchema),
});
export type BillPreview = z.infer<typeof billPreviewResultSchema>;

const statusTotals = z.object({ count: z.number().int(), total_charge: z.number(), amount_paid: z.number(), outstanding: z.number() });

export const billsSummarySchema = z.object({
  start_date: z.string().nullable(),
  end_date: z.string().nullable(),
  basis: z.string(),
  by_status: z.object({ unpaid: statusTotals, partial: statusTotals, paid: statusTotals, cancelled: statusTotals }),
  billed: z.number(),
  collected_on_bills: z.number(),
  outstanding_now: z.number(),
  overdue_now: z.number(),
  overdue_count: z.number().int(),
});
export type BillsSummary = z.infer<typeof billsSummarySchema>;

// ---------- Payments ----------

export const paymentSchema = z.object({
  id: z.number().int(),
  customer_id: z.number().int(),
  customer_name: z.string(),
  bill_id: z.number().int().nullable(),
  bill_number: z.string().nullable(),
  received_by: z.number().int().nullable(),
  received_by_name: z.string().nullable(),
  amount: z.number(),
  paid_on: z.string(),
  mode: z.enum(PAYMENT_MODES),
  note: z.string().nullable(),
  is_reversed: z.boolean(),
});
export type Payment = z.infer<typeof paymentSchema>;

export const createPaymentSchema = z
  .object({
    customer_id: idSchema,
    /** Leave out to record an advance; advances are applied to the customer's next bill. */
    bill_id: idSchema.optional(),
    received_by: idSchema.optional(),
    amount: positiveMoneySchema,
    paid_on: dateSchema.optional(),
    mode: z.enum(PAYMENT_MODES),
    note: z.string().trim().max(500).optional(),
  })
  .strict();
export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;

export const reversePaymentSchema = z.object({ reason: textSchema("a reason", 500) }).strict();
export type ReversePaymentInput = z.infer<typeof reversePaymentSchema>;

export const paymentsQuerySchema = z
  .object({
    ...listQueryShape,
    customer_id: idSchema.optional(),
    bill_id: idSchema.optional(),
    received_by: idSchema.optional(),
    mode: z.enum(PAYMENT_MODES).optional(),
    paid_on: dateSchema.optional(),
    startDate: dateSchema.optional(),
    endDate: dateSchema.optional(),
    reversed: queryBoolean.optional(),
    order: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict();
export type PaymentsQuery = z.infer<typeof paymentsQuerySchema>;

export const dailyReportQuerySchema = z.object({ date: dateSchema.optional() }).strict();
export const monthlyReportQuerySchema = z
  .object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use YYYY-MM").optional() })
  .strict();

const modeTotals = z.object({ cash: z.number(), upi: z.number(), bank: z.number(), total: z.number(), count: z.number().int() });

export const paymentSummarySchema = z.object({
  start_date: z.string(),
  end_date: z.string(),
  basis: z.string(),
  totals: modeTotals,
  on_bills: z.number(),
  advances: z.number(),
  reversed: z.object({ count: z.number().int(), amount: z.number() }),
});
export type PaymentSummary = z.infer<typeof paymentSummarySchema>;

export const dailyPaymentReportSchema = z.object({
  date: z.string(),
  totals: modeTotals,
  payments: z.array(paymentSchema),
});
export type DailyPaymentReport = z.infer<typeof dailyPaymentReportSchema>;

export const monthlyPaymentReportSchema = z.object({
  month: z.string(),
  totals: modeTotals,
  days: z.array(modeTotals.extend({ date: z.string() })),
});
export type MonthlyPaymentReport = z.infer<typeof monthlyPaymentReportSchema>;

// ---------- Receipt ----------

export const receiptSchema = z.object({
  business: z.object({ name: z.string(), address: z.string(), phone: z.string() }),
  bill: billSchema,
  customer: z.object({ id: z.number().int(), name: z.string(), address: z.string(), whatsapp_no: z.string() }),
  days: z.array(
    z.object({ date: z.string(), morning: z.number().nullable(), evening: z.number().nullable(), amount: z.number(), delivered: z.boolean() }),
  ),
  payments: z.array(paymentSchema),
});
export type Receipt = z.infer<typeof receiptSchema>;
