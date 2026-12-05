import type { Ledger, LedgerRow, PaymentMode } from "@milk/shared";
import type { Decimal } from "decimal.js";
import { env } from "../../config/env.js";
import { query, queryOne } from "../../db/query.js";
import { dec, litres, money } from "../../kernel/money.js";

const MODE_LABEL: Readonly<Record<PaymentMode, string>> = { cash: "Cash", upi: "UPI", bank: "Bank" };
const KIND_ORDER = { opening: 0, bill: 1, payment: 2 } as const;

interface Movement {
  date: string;
  kind: LedgerRow["kind"];
  id: number;
  description: string;
  reference: string | null;
  debit: Decimal;
  credit: Decimal;
}

async function movements(customerId: number): Promise<Movement[]> {
  const bills = await query<{
    id: number; bill_number: string; start_date: string; end_date: string; posted_on: string;
    milk_charge: string; delivery_charge: string; previous_balance: string;
  }>(
    `SELECT id, bill_number, start_date, end_date, (generated_at AT TIME ZONE $2)::date::text AS posted_on,
       milk_charge, delivery_charge, previous_balance
     FROM bills WHERE customer_id = $1 AND bill_status <> 'cancelled' ORDER BY start_date, id`,
    [customerId, env.BUSINESS_TZ],
  );
  const payments = await query<{ id: number; paid_on: string; amount: string; mode: PaymentMode; bill_number: string | null }>(
    `SELECT p.id, p.paid_on, p.amount, p.mode, b.bill_number FROM effective_payments p
     LEFT JOIN bills b ON b.id = p.bill_id WHERE p.customer_id = $1`,
    [customerId],
  );
  const rows: Movement[] = [];
  const first = bills[0];
  // Only the first bill's previous balance is new money owed (an opening carry-forward);
  // later bills' previous balances are already in this ledger.
  if (first && dec(first.previous_balance).gt(0)) {
    rows.push({
      date: first.posted_on, kind: "opening", id: first.id, description: "Opening balance carried forward",
      reference: first.bill_number, debit: dec(first.previous_balance), credit: dec(0),
    });
  }
  for (const bill of bills) {
    rows.push({
      date: bill.posted_on, kind: "bill", id: bill.id,
      description: `Bill for ${bill.start_date} to ${bill.end_date}`,
      reference: bill.bill_number, debit: dec(bill.milk_charge).plus(bill.delivery_charge), credit: dec(0),
    });
  }
  for (const payment of payments) {
    rows.push({
      date: payment.paid_on, kind: "payment", id: payment.id,
      description: `Payment (${MODE_LABEL[payment.mode]})${payment.bill_number ? "" : " - advance"}`,
      reference: payment.bill_number, debit: dec(0), credit: dec(payment.amount),
    });
  }
  return rows.sort((a, b) => a.date.localeCompare(b.date) || KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.id - b.id);
}

/** Customer ledger: charges when bills are generated, effective payments, running balance. */
export async function customerLedger(customerId: number, startDate?: string, endDate?: string): Promise<Ledger> {
  let balance = dec(0);
  let opening = dec(0);
  const rows: LedgerRow[] = [];
  for (const item of await movements(customerId)) {
    if (endDate && item.date > endDate) break;
    balance = balance.plus(item.debit).minus(item.credit);
    if (startDate && item.date < startDate) {
      opening = balance;
      continue;
    }
    rows.push({
      date: item.date, kind: item.kind, description: item.description, reference: item.reference,
      debit: money(item.debit), credit: money(item.credit), balance: money(balance),
    });
  }
  const unbilled = await queryOne<{ entries: number; litres: string; amount: string }>(
    `SELECT count(*)::int AS entries, COALESCE(sum(milk_quantity), 0) AS litres, COALESCE(sum(amount), 0) AS amount
     FROM daily_entries WHERE customer_id = $1 AND bill_id IS NULL AND status = 'present'
       AND ($2::date IS NULL OR entry_date <= $2::date)`,
    [customerId, endDate ?? null],
  );
  return {
    customer_id: customerId,
    start_date: startDate ?? null,
    end_date: endDate ?? null,
    opening_balance: money(opening),
    rows,
    closing_balance: money(balance),
    unbilled: { entries: unbilled?.entries ?? 0, litres: litres(unbilled?.litres ?? "0"), amount: money(unbilled?.amount ?? "0") },
    basis:
      "Charges are posted when a bill is generated (milk + delivery). The first bill's previous balance is the opening " +
      "carry-forward. Payments exclude reversed ones. Milk not yet billed is shown separately and is not in the balance.",
  };
}
