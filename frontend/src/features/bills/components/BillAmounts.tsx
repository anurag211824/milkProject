import type { Bill } from "@milk/shared";
import { formatDate, formatLitres, formatMoney } from "../../../lib/format";
import "./BillAmounts.css";

/** The bill as people read it on paper: each charge, the total, what was paid, what is left. */
export function BillAmounts({ bill }: { bill: Bill }) {
  return (
    <div className="bill-amounts">
      <dl>
        <div><dt>Milk ({formatLitres(bill.total_milk)})</dt><dd className="num">{formatMoney(bill.milk_charge)}</dd></div>
        <div><dt>Delivery</dt><dd className="num">{formatMoney(bill.delivery_charge)}</dd></div>
        <div><dt>Earlier balance</dt><dd className="num">{formatMoney(bill.previous_balance)}</dd></div>
        <div className="bill-amounts__strong"><dt>Total</dt><dd className="num">{formatMoney(bill.total_charge)}</dd></div>
        <div><dt>Paid</dt><dd className="num">{formatMoney(bill.amount_paid)}</dd></div>
      </dl>
      <div className="bill-amounts__due" data-overdue={bill.is_overdue || undefined}>
        <span>{bill.is_superseded ? "Moved to the next bill" : bill.bill_status === "cancelled" ? "Cancelled" : "Still to pay"}</span>
        <strong className="num">{formatMoney(bill.outstanding)}</strong>
        {bill.outstanding > 0 && !bill.is_superseded && <span>Due by {formatDate(bill.due_date)}</span>}
      </div>
    </div>
  );
}
