import type { Payment } from "@milk/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Undo2 } from "lucide-react";
import { useState } from "react";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { Field } from "../../../components/ui/Field";
import { TextArea } from "../../../components/ui/TextArea";
import { toApiError } from "../../../lib/apiError";
import { formatDate, formatMoney } from "../../../lib/format";
import { reversePayment } from "../api/payments.api";
import "./ReversePaymentDialog.css";

/** Undo a wrong payment. Nothing is deleted: the payment stays, marked reversed, with the reason. */
export function ReversePaymentDialog({ payment, onDone }: { payment: Payment; onDone: (message: string) => void }) {
  const [reason, setReason] = useState("");
  const queryClient = useQueryClient();
  const reverse = useMutation({
    mutationFn: () => reversePayment(payment.id, reason),
    onSuccess: async () => {
      await Promise.all(["bills", "payments", "customers"].map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
      onDone(`Payment of ${formatMoney(payment.amount)} reversed`);
    },
  });
  const error = reverse.isError ? toApiError(reverse.error) : null;

  return (
    <Dialog
      open
      title="Undo this payment?"
      description={`${formatMoney(payment.amount)} from ${payment.customer_name} on ${formatDate(payment.paid_on)}. It stays in the records, marked reversed.`}
      onClose={() => onDone("")}
    >
      <form className="reverse-payment" onSubmit={(event) => { event.preventDefault(); reverse.mutate(); }} noValidate>
        {error && !error.fieldErrors.reason && <Alert tone="danger" title={error.message} />}
        <Field label="Why?" htmlFor="reverse-reason" error={error?.fieldErrors.reason}>
          <TextArea id="reverse-reason" rows={2} value={reason} onChange={(event) => setReason(event.target.value)} autoFocus placeholder="For example: entered twice" />
        </Field>
        <div className="reverse-payment__actions">
          <Button variant="secondary" onClick={() => onDone("")}>Keep it</Button>
          <Button type="submit" variant="danger" icon={Undo2} loading={reverse.isPending} disabled={reason.trim().length === 0}>Undo payment</Button>
        </div>
      </form>
    </Dialog>
  );
}
