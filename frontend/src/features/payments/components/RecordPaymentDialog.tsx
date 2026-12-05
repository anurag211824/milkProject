import { createPaymentSchema, type Bill, type PaymentMode } from "@milk/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { IndianRupee } from "lucide-react";
import { useState } from "react";
import { useCan } from "../../../app/usePermissions";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { Field } from "../../../components/ui/Field";
import { SegmentedControl } from "../../../components/ui/SegmentedControl";
import { TextInput } from "../../../components/ui/TextInput";
import { toApiError } from "../../../lib/apiError";
import { formatMoney, todayIso } from "../../../lib/format";
import { validate } from "../../../lib/forms";
import { openBillsOfQuery } from "../../bills/api/bills.queries";
import { sendReceipt } from "../../messages/api/messages.api";
import { recordPayment } from "../api/payments.api";
import "./RecordPaymentDialog.css";

const MODES = [{ value: "cash", label: "Cash" }, { value: "upi", label: "UPI" }, { value: "bank", label: "Bank" }] as const;

/**
 * Money received from a customer. Picks their latest open bill automatically (amount pre-filled with
 * what is due); extra money or no bill means an advance, which the next bill uses up.
 */
export function RecordPaymentDialog({ customerId, customerName, bill, onDone }: {
  customerId: number;
  customerName: string;
  bill?: Bill | undefined;
  onDone: (message: string) => void;
}) {
  const can = useCan();
  const queryClient = useQueryClient();
  const seesBills = can("bills:read");
  const openBills = useQuery({ ...openBillsOfQuery(customerId), enabled: seesBills && !bill });
  const target = bill ?? openBills.data?.[0];
  const [useBill, setUseBill] = useState(true);
  const [amount, setAmount] = useState(bill ? String(bill.outstanding) : "");
  const [mode, setMode] = useState<PaymentMode>("cash");
  const [paidOn, setPaidOn] = useState(todayIso());
  const [sendReceiptToo, setSendReceiptToo] = useState(can("messages:write"));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const billId = useBill && target ? target.id : undefined;
  const shownAmount = amount === "" && target && useBill && !bill ? String(target.outstanding) : amount;

  const save = useMutation({
    mutationFn: async () => {
      const checked = validate(createPaymentSchema, {
        customer_id: customerId, bill_id: billId, amount: Number(shownAmount), mode, paid_on: paidOn,
      });
      if (!("data" in checked)) {
        setErrors(checked.fieldErrors);
        throw new Error(checked.message);
      }
      const payment = await recordPayment(checked.data);
      if (sendReceiptToo) await sendReceipt(payment.id).catch(() => undefined);
      return payment;
    },
    onSuccess: async (payment) => {
      await Promise.all(["bills", "payments", "customers", "messages", "deliveries"].map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
      onDone(`${formatMoney(payment.amount)} received from ${customerName}${sendReceiptToo ? ". Receipt sent on WhatsApp." : ""}`);
    },
    onError: (error) => {
      const apiError = toApiError(error);
      if (Object.keys(apiError.fieldErrors).length > 0) setErrors({ ...apiError.fieldErrors });
    },
  });

  const failure = save.isError && Object.keys(errors).length === 0 ? toApiError(save.error).message : null;

  return (
    <Dialog open title={`Money from ${customerName}`} onClose={() => onDone("")}>
      <form className="record-payment" noValidate onSubmit={(event) => { event.preventDefault(); setErrors({}); save.mutate(); }}>
        {failure && <Alert tone="danger" title={failure} />}
        {target && (
          <div className="record-payment__for">
            <SegmentedControl
              label="What is it for?"
              value={useBill ? "bill" : "advance"}
              options={[{ value: "bill", label: `Bill ${target.bill_number}` }, { value: "advance", label: "Advance" }]}
              onChange={(value) => setUseBill(value === "bill")}
            />
            <p>{useBill ? `${formatMoney(target.outstanding)} is due on this bill.` : "Kept as an advance and used on the next bill."}</p>
          </div>
        )}
        {!target && <p className="record-payment__note">No open bill, so this is kept as an advance for the next bill.</p>}
        <Field label="Amount (₹)" htmlFor="pay-amount" error={errors.amount}>
          <TextInput
            id="pay-amount"
            type="number"
            inputMode="decimal"
            min="0"
            step="1"
            autoFocus
            value={shownAmount}
            onChange={(event) => setAmount(event.target.value)}
            className="num record-payment__amount"
            invalid={Boolean(errors.amount)}
          />
        </Field>
        <Field label="Paid by" htmlFor="pay-mode">
          <SegmentedControl label="Paid by" value={mode} options={MODES} onChange={setMode} />
        </Field>
        <Field label="Date" htmlFor="pay-date" error={errors.paid_on}>
          <TextInput id="pay-date" type="date" value={paidOn} max={todayIso()} onChange={(event) => setPaidOn(event.target.value)} />
        </Field>
        {can("messages:write") && (
          <label className="record-payment__check">
            <input type="checkbox" checked={sendReceiptToo} onChange={(event) => setSendReceiptToo(event.target.checked)} />
            Send a receipt on WhatsApp
          </label>
        )}
        <div className="record-payment__actions">
          <Button variant="secondary" onClick={() => onDone("")}>Cancel</Button>
          <Button type="submit" icon={IndianRupee} loading={save.isPending}>Save payment</Button>
        </div>
      </form>
    </Dialog>
  );
}
