import type { BillPreview, CancelBillInput, GenerateBillInput, BillPreviewInput, Bill } from "@milk/shared";
import { env } from "../../config/env.js";
import { isPgError } from "../../db/pgErrors.js";
import { query, queryOne, type Queryable } from "../../db/query.js";
import { withTransaction } from "../../db/transaction.js";
import { ApiError } from "../../kernel/ApiError.js";
import { addDays, endOfMonth, todayInBusinessTz } from "../../kernel/dates.js";
import { formatDay } from "../../kernel/format.js";
import { dec, litres, money } from "../../kernel/money.js";
import { writeAudit, type AuditContext } from "../audit-logs/audit.repository.js";
import { calculateBill, type BillCalculation } from "./billCalculator.js";
import { findBill, refreshBillPayments, toBill } from "./bills.repository.js";
import * as gen from "./generation.repository.js";

interface Prepared {
  customer: { id: number; name: string };
  start: string;
  end: string;
  calc: BillCalculation;
  previousBillNumber: string | null;
  advanceIds: number[];
  advancesTotal: string;
  warnings: BillPreview["warnings"];
}

async function loadCustomer(id: number, lock: boolean, db: Queryable) {
  const customer = await queryOne<{ id: number; name: string }>(
    `SELECT id, name FROM customers WHERE id = $1${lock ? " FOR UPDATE" : ""}`,
    [id],
    db,
  );
  if (!customer) throw ApiError.unprocessable("Customer not found", [{ path: "customer_id", message: "Choose an existing customer" }]);
  return customer;
}

/** Everything preview and generate share: the period (suggested when not given), rules, totals and warnings. */
async function prepare(input: BillPreviewInput, lock: boolean, db: Queryable): Promise<Prepared> {
  const today = todayInBusinessTz();
  const customer = await loadCustomer(input.customer_id, lock, db);
  const latest = await gen.latestBill(customer.id, db);
  const start = input.start_date ?? (latest ? addDays(latest.end_date, 1) : ((await gen.earliestUnbilledDate(customer.id, null, db)) ?? today));
  const monthEnd = endOfMonth(start);
  const end = input.end_date ?? (monthEnd < today ? monthEnd : today);
  if (start > today || end > today) {
    throw ApiError.unprocessable("Bills can only cover days that have already happened", [{ path: "end_date", message: `Pick ${formatDay(today)} or earlier` }]);
  }
  if (end < start) throw ApiError.unprocessable("The end date must be on or after the start date", [{ path: "end_date", message: "Pick a later end date" }]);
  if (latest && start <= latest.end_date) {
    throw ApiError.conflict(
      `${customer.name}'s last bill (${latest.bill_number}) runs until ${formatDay(latest.end_date)}. Start the new bill on ${formatDay(addDays(latest.end_date, 1))} or later.`,
    );
  }
  const entries = await gen.eligibleEntries(customer.id, start, end, db);
  const charges = await gen.deliveryChargesByDay(customer.id, start, end, db);
  const previous = await gen.previousBill(customer.id, start, db);
  const calc = calculateBill({
    entries,
    deliveryChargeOn: (date) => charges.get(date) ?? "0",
    previousBalance: previous?.outstanding ?? "0",
    endDate: end,
    dueDays: env.BILL_DUE_DAYS,
  });
  // Advances are used oldest first, whole payments only, while they fit inside the new total.
  const advanceIds: number[] = [];
  let applied = dec(0);
  for (const advance of await gen.openAdvances(customer.id, db)) {
    if (applied.plus(advance.amount).gt(calc.totalCharge)) break;
    applied = applied.plus(advance.amount);
    advanceIds.push(advance.id);
  }
  const warnings: BillPreview["warnings"] = [];
  const missing = await gen.missingSessions(customer.id, start, end, db);
  if (missing.length > 0) {
    const sample = missing.slice(0, 3).map((m) => `${formatDay(m.day)} ${m.session}`).join(", ");
    warnings.push({ kind: "missing_entries", message: `${missing.length} expected session(s) have no entry, for example ${sample}. They will not be billed.` });
  }
  const older = await gen.countUnbilledBefore(customer.id, start, db);
  if (older > 0) warnings.push({ kind: "older_unbilled", message: `${older} older entr${older === 1 ? "y is" : "ies are"} before this period and not billed.` });
  return { customer, start, end, calc, previousBillNumber: previous?.bill_number ?? null, advanceIds, advancesTotal: applied.toFixed(2), warnings };
}

function toPreview(p: Prepared): BillPreview {
  return {
    customer_id: p.customer.id,
    customer_name: p.customer.name,
    start_date: p.start,
    end_date: p.end,
    total_milk: litres(p.calc.totalMilk),
    milk_charge: money(p.calc.milkCharge),
    delivery_days: p.calc.deliveryDays.length,
    delivery_charge: money(p.calc.deliveryCharge),
    previous_balance: money(p.calc.previousBalance),
    previous_bill_number: p.previousBillNumber,
    total_charge: money(p.calc.totalCharge),
    advances_to_apply: money(p.advancesTotal),
    due_date: p.calc.dueDate,
    present_entries: p.calc.presentEntries,
    absent_entries: p.calc.absentEntries,
    warnings: p.warnings,
  };
}

/** Calculates a bill without saving anything. */
export async function preview(input: BillPreviewInput): Promise<BillPreview> {
  return withTransaction(async (client) => {
    const prepared = await prepare(input, false, client);
    return toPreview(prepared);
  });
}

/** Creates the bill, links every eligible entry and applies advances, all in one transaction. */
export async function generate(input: GenerateBillInput, audit: AuditContext): Promise<Bill> {
  try {
    return await withTransaction(async (client) => {
      const prepared = await prepare(input, true, client);
      if (prepared.calc.presentEntries === 0) {
        throw ApiError.unprocessable("There is no milk to bill in this period", [{ path: "start_date", message: "No milk entries in these dates" }]);
      }
      const billNumber = await gen.nextBillNumber(todayInBusinessTz().slice(0, 7), client);
      const billId = await gen.insertBill(
        {
          customer_id: prepared.customer.id,
          bill_number: billNumber,
          start_date: prepared.start,
          end_date: prepared.end,
          total_milk: prepared.calc.totalMilk.toFixed(3),
          milk_charge: prepared.calc.milkCharge.toFixed(2),
          delivery_charge: prepared.calc.deliveryCharge.toFixed(2),
          previous_balance: prepared.calc.previousBalance.toFixed(2),
          total_charge: prepared.calc.totalCharge.toFixed(2),
          due_date: prepared.calc.dueDate,
        },
        client,
      );
      const linked = await gen.linkEntries(billId, prepared.calc.entryIds, client);
      if (linked !== prepared.calc.entryIds.length) throw ApiError.conflict("Some entries were billed by someone else just now. Try again.");
      await gen.applyAdvances(billId, prepared.advanceIds, client);
      await refreshBillPayments(billId, client);
      const row = await findBill(billId, client);
      if (!row) throw new Error("Generated bill not found");
      const bill = toBill(row, todayInBusinessTz());
      await writeAudit(audit, { action: "bills.generate", entity: "bills", entityId: billId, after: bill }, client);
      return bill;
    });
  } catch (error) {
    if (isPgError(error) && error.code === "23505") throw ApiError.conflict("A bill for this customer and period already exists");
    throw error;
  }
}

/** Cancels a bill that has no payments of its own and was not carried into a later bill. */
export async function cancel(billId: number, input: CancelBillInput, audit: AuditContext): Promise<Bill> {
  return withTransaction(async (client) => {
    const before = await findBill(billId, client);
    if (!before) throw ApiError.notFound("Bill not found");
    await client.query("SELECT id FROM customers WHERE id = $1 FOR UPDATE", [before.customer_id]);
    await client.query("SELECT id FROM bills WHERE id = $1 FOR UPDATE", [billId]);
    if (before.bill_status === "cancelled") throw ApiError.conflict("This bill is already cancelled");
    const later = await queryOne<{ bill_number: string }>(
      `SELECT bill_number FROM bills WHERE customer_id = $1 AND bill_status <> 'cancelled' AND start_date > $2 ORDER BY start_date LIMIT 1`,
      [before.customer_id, before.end_date],
      client,
    );
    if (later) throw ApiError.conflict(`This balance was carried into ${later.bill_number}. Cancel that bill first.`);
    const direct = await query<{ id: number }>(
      `SELECT p.id FROM effective_payments p WHERE p.bill_id = $1 AND NOT p.auto_applied`,
      [billId],
      client,
    );
    if (direct.length > 0) throw ApiError.conflict(`This bill has ${direct.length} payment(s). Reverse them first, then cancel.`);
    await gen.releaseBill(billId, client);
    await client.query("UPDATE bills SET bill_status = 'cancelled', amount_paid = 0 WHERE id = $1", [billId]);
    await client.query("INSERT INTO bill_adjustments (bill_id, kind, reason, created_by) VALUES ($1, 'cancellation', $2, $3)", [billId, input.reason, audit.actorId]);
    const row = await findBill(billId, client);
    if (!row) throw new Error("Cancelled bill not found");
    const after = toBill(row, todayInBusinessTz());
    await writeAudit(audit, { action: "bills.cancel", entity: "bills", entityId: billId, before: toBill(before, todayInBusinessTz()), after: { ...after, reason: input.reason } }, client);
    return after;
  });
}
