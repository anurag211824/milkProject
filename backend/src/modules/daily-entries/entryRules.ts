import type { EntryStatus, FieldError, FulfillmentMode, Session } from "@milk/shared";
import { dec, lineAmount } from "../../kernel/money.js";

export interface PlanTerms {
  morning_qty: string;
  evening_qty: string;
  price_agreed: string;
  is_home_delivery: boolean;
}

export interface EntryRequest {
  session: Session;
  status: EntryStatus;
  milk_quantity?: number | undefined;
  fulfillment_mode?: FulfillmentMode | undefined;
  rate_at_time?: number | undefined;
  amount?: number | undefined;
}

/** Exact values written to daily_entries (NUMERIC as strings so nothing passes through float math). */
export interface EntryValues {
  status: EntryStatus;
  milk_quantity: string;
  rate_at_time: string;
  amount: string;
  fulfillment_mode: FulfillmentMode;
}

export type EntryResolution = { ok: true; values: EntryValues } | { ok: false; error: FieldError };

/**
 * The daily-entry rules (build prompt 4.7), as a pure function:
 * quantity defaults to the plan's litres for the session, rate to the agreed price,
 * delivery mode to the plan's; absent forces 0 litres and 0 amount;
 * amount = round(quantity x rate, 2) and a client-sent amount must match it.
 */
export function resolveEntry(request: EntryRequest, plan: PlanTerms): EntryResolution {
  const planned = request.session === "morning" ? plan.morning_qty : plan.evening_qty;
  const quantity = request.status === "absent" ? dec(0) : dec(request.milk_quantity ?? planned);
  const rate = dec(request.rate_at_time ?? plan.price_agreed);
  const amount = request.status === "absent" ? dec(0) : lineAmount(quantity.toString(), rate.toString());
  if (request.amount !== undefined && !dec(request.amount).equals(amount)) {
    return {
      ok: false,
      error: { path: "amount", message: `Amount must be ${amount.toFixed(2)} (litres x rate); leave it out to calculate it automatically` },
    };
  }
  return {
    ok: true,
    values: {
      status: request.status,
      milk_quantity: quantity.toFixed(3),
      rate_at_time: rate.toFixed(2),
      amount: amount.toFixed(2),
      fulfillment_mode: request.fulfillment_mode ?? (plan.is_home_delivery ? "home_delivery" : "pickup"),
    },
  };
}
