import type { BillPreview } from "@milk/shared";
import { CalendarRange, FileCheck2, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Form, useActionData, useNavigation, useSearchParams } from "react-router";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { TextInput } from "../../../components/ui/TextInput";
import { formatDate, formatLitres, formatMoney, todayIso } from "../../../lib/format";
import { isFailure } from "../../../lib/forms";
import type { newBillAction } from "../routes";
import "./BillPreviewPanel.css";

/** Step 2: the numbers in plain words, any warnings, and one button to create the bill. */
export function BillPreviewPanel({ preview }: { preview: BillPreview }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [editing, setEditing] = useState(false);
  const [start, setStart] = useState(preview.start_date);
  const [end, setEnd] = useState(preview.end_date);
  const result = useActionData<typeof newBillAction>();
  const navigation = useNavigation();
  const due = preview.total_charge - preview.advances_to_apply;

  function applyDates() {
    const next = new URLSearchParams(searchParams);
    next.set("start", start);
    next.set("end", end);
    setSearchParams(next, { replace: true });
    setEditing(false);
  }

  const rows: [string, string][] = [
    [`Milk: ${formatLitres(preview.total_milk)} on ${preview.present_entries} delivery${preview.present_entries === 1 ? "" : "s"}`, formatMoney(preview.milk_charge)],
    [`Delivery charge: ${preview.delivery_days} day${preview.delivery_days === 1 ? "" : "s"}`, formatMoney(preview.delivery_charge)],
    [preview.previous_bill_number ? `Unpaid from ${preview.previous_bill_number}` : "Earlier balance", formatMoney(preview.previous_balance)],
  ];

  return (
    <section className="bill-preview" aria-labelledby="bill-preview-title">
      <div className="bill-preview__period">
        <h2 id="bill-preview-title">{preview.customer_name}</h2>
        {editing ? (
          <div className="bill-preview__dates">
            <label>From <TextInput type="date" value={start} max={todayIso()} onChange={(e) => setStart(e.target.value)} /></label>
            <label>To <TextInput type="date" value={end} max={todayIso()} onChange={(e) => setEnd(e.target.value)} /></label>
            <Button variant="secondary" onClick={applyDates}>Show</Button>
          </div>
        ) : (
          <p>
            {formatDate(preview.start_date)} to {formatDate(preview.end_date)}
            <Button variant="ghost" icon={CalendarRange} onClick={() => setEditing(true)}>Change dates</Button>
          </p>
        )}
      </div>
      <dl className="bill-preview__lines">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd className="num">{value}</dd>
          </div>
        ))}
        <div className="bill-preview__total">
          <dt>Bill total</dt>
          <dd className="num">{formatMoney(preview.total_charge)}</dd>
        </div>
        {preview.advances_to_apply > 0 && (
          <div>
            <dt>Advance already paid (used on this bill)</dt>
            <dd className="num">− {formatMoney(preview.advances_to_apply)}</dd>
          </div>
        )}
      </dl>
      <p className="bill-preview__due">
        To pay: <strong className="num">{formatMoney(due)}</strong> by {formatDate(preview.due_date)}
      </p>
      {preview.warnings.map((warning) => (
        <p key={warning.kind} className="bill-preview__warning">
          <TriangleAlert aria-hidden="true" size={18} /> {warning.message}
        </p>
      ))}
      {isFailure(result) && <Alert tone="danger" title={result.message} />}
      {preview.present_entries === 0 ? (
        <Alert tone="info" title="There is no milk to bill in these dates">Pick other dates, or enter the milk in the daily register first.</Alert>
      ) : (
        <Form method="post" className="bill-preview__confirm">
          <input type="hidden" name="customer_id" value={preview.customer_id} />
          <input type="hidden" name="start_date" value={preview.start_date} />
          <input type="hidden" name="end_date" value={preview.end_date} />
          <Button type="submit" size="lg" block icon={FileCheck2} loading={navigation.state === "submitting"}>
            Create bill for {formatMoney(preview.total_charge)}
          </Button>
        </Form>
      )}
    </section>
  );
}
