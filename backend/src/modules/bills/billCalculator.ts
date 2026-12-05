import type { EntryStatus, FulfillmentMode } from "@milk/shared";
import type { Decimal } from "decimal.js";
import { addDays } from "../../kernel/dates.js";
import { dec } from "../../kernel/money.js";

export interface BillableEntry {
  id: number;
  entry_date: string;
  status: EntryStatus;
  milk_quantity: string;
  amount: string;
  fulfillment_mode: FulfillmentMode;
  delivered: boolean;
}

export interface BillInput {
  entries: readonly BillableEntry[];
  /** The plan's delivery charge on a date (the plan covering that date). */
  deliveryChargeOn: (date: string) => string;
  previousBalance: string;
  endDate: string;
  dueDays: number;
}

export interface BillCalculation {
  entryIds: number[];
  presentEntries: number;
  absentEntries: number;
  totalMilk: Decimal;
  milkCharge: Decimal;
  deliveryDays: string[];
  deliveryCharge: Decimal;
  previousBalance: Decimal;
  totalCharge: Decimal;
  dueDate: string;
}

/**
 * The bill rules (build prompt 4.7), shared by preview and generate:
 * - every unbilled entry in the period is attached (absent ones too, so they lock);
 * - milk charge and litres come only from present entries, using each entry's captured amount;
 * - delivery is charged once per calendar date with at least one completed home delivery,
 *   at that date's plan rate;
 * - total = milk + delivery + previous balance; due = end date + BILL_DUE_DAYS.
 */
export function calculateBill(input: BillInput): BillCalculation {
  const present = input.entries.filter((entry) => entry.status === "present");
  const deliveryDays = [
    ...new Set(
      present
        .filter((entry) => entry.fulfillment_mode === "home_delivery" && entry.delivered)
        .map((entry) => entry.entry_date),
    ),
  ].sort();
  const totalMilk = present.reduce((total, entry) => total.plus(entry.milk_quantity), dec(0));
  const milkCharge = present.reduce((total, entry) => total.plus(entry.amount), dec(0));
  const deliveryCharge = deliveryDays.reduce((total, date) => total.plus(input.deliveryChargeOn(date)), dec(0));
  const previousBalance = dec(input.previousBalance);
  return {
    entryIds: input.entries.map((entry) => entry.id),
    presentEntries: present.length,
    absentEntries: input.entries.length - present.length,
    totalMilk,
    milkCharge,
    deliveryDays,
    deliveryCharge,
    previousBalance,
    totalCharge: milkCharge.plus(deliveryCharge).plus(previousBalance),
    dueDate: addDays(input.endDate, input.dueDays),
  };
}
