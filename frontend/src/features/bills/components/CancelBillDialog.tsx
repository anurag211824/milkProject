import type { Bill } from "@milk/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Ban } from "lucide-react";
import { useState } from "react";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { Field } from "../../../components/ui/Field";
import { TextArea } from "../../../components/ui/TextArea";
import { toApiError } from "../../../lib/apiError";
import { cancelBill } from "../api/bills.api";
import "./CancelBillDialog.css";

/** Cancelling frees the milk entries so a corrected bill can be made. A reason is always kept. */
export function CancelBillDialog({ bill, onDone }: { bill: Bill; onDone: (message: string) => void }) {
  const [reason, setReason] = useState("");
  const queryClient = useQueryClient();
  const cancel = useMutation({
    mutationFn: () => cancelBill(bill.id, reason),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["bills"] });
      await queryClient.invalidateQueries({ queryKey: ["customers"] });
      onDone(`${bill.bill_number} cancelled. Its milk can be billed again.`);
    },
  });
  const error = cancel.isError ? toApiError(cancel.error) : null;

  return (
    <Dialog open title={`Cancel ${bill.bill_number}?`} description="The milk entries become unbilled again so you can make a corrected bill." onClose={() => onDone("")}>
      <form className="cancel-bill-dialog" onSubmit={(event) => { event.preventDefault(); cancel.mutate(); }} noValidate>
        {error && !error.fieldErrors.reason && <Alert tone="danger" title={error.message} />}
        <Field label="Why?" htmlFor="cancel-reason" error={error?.fieldErrors.reason}>
          <TextArea id="cancel-reason" rows={2} value={reason} onChange={(event) => setReason(event.target.value)} autoFocus placeholder="For example: wrong dates" />
        </Field>
        <div className="cancel-bill-dialog__actions">
          <Button variant="secondary" onClick={() => onDone("")}>Keep the bill</Button>
          <Button type="submit" variant="danger" icon={Ban} loading={cancel.isPending} disabled={reason.trim().length === 0}>Cancel bill</Button>
        </div>
      </form>
    </Dialog>
  );
}
