import { createEmployeePaymentSchema, type EmployeePaymentType, type PaymentMode } from "@milk/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Wallet } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { Field } from "../../../components/ui/Field";
import { SegmentedControl } from "../../../components/ui/SegmentedControl";
import { TextInput } from "../../../components/ui/TextInput";
import { toApiError } from "../../../lib/apiError";
import { monthLong } from "../../../lib/dates";
import { formatMoney, todayIso } from "../../../lib/format";
import { numberValue, textValue, validate } from "../../../lib/forms";
import { staffKeys } from "../../staff/api/staff.queries";
import { payrollKeys, payStaff } from "../api/payroll.api";
import "./PayStaffDialog.css";

export interface PayTarget {
  employee_id: number;
  employee_name: string;
  pending: number;
}

const TYPES = [{ value: "salary", label: "Salary" }, { value: "advance", label: "Advance" }, { value: "bonus", label: "Bonus" }] as const;
const MODES = [{ value: "cash", label: "Cash" }, { value: "upi", label: "UPI" }, { value: "bank", label: "Bank" }] as const;

/** Pay salary (amount filled in with what is still due), an advance or a bonus. */
export function PayStaffDialog({ target, month, onDone }: { target: PayTarget; month: string; onDone: (message: string) => void }) {
  const [type, setType] = useState<EmployeePaymentType>(target.pending > 0 ? "salary" : "advance");
  const [mode, setMode] = useState<PaymentMode>("cash");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: payStaff,
    onSuccess: async (payment) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: payrollKeys.all }),
        queryClient.invalidateQueries({ queryKey: staffKeys.payments(payment.employee_id) }),
      ]);
      onDone(`${formatMoney(payment.amount)} paid to ${payment.employee_name}`);
    },
    onError: (error) => setErrors({ ...toApiError(error).fieldErrors }),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const checked = validate(createEmployeePaymentSchema, {
      employee_id: target.employee_id, amount: numberValue(form, "amount"), type, for_month: month,
      paid_on: textValue(form, "paid_on"), mode, note: textValue(form, "note"),
    });
    if (!("data" in checked)) return setErrors(checked.fieldErrors);
    setErrors({});
    save.mutate(checked.data);
  }

  const suggested = type === "salary" && target.pending > 0 ? Math.round(target.pending * 100) / 100 : undefined;
  const failure = save.isError && Object.keys(errors).length === 0 ? toApiError(save.error).message : null;
  return (
    <Dialog open title={`Pay ${target.employee_name}`} description={`For ${monthLong(month)}`} onClose={() => onDone("")}>
      <form className="pay-staff-dialog" onSubmit={submit} noValidate>
        {(failure ?? errors.for_month ?? errors.employee_id) && <Alert tone="danger" title={failure ?? errors.for_month ?? errors.employee_id} />}
        <SegmentedControl<EmployeePaymentType> label="What is this?" value={type} options={TYPES} onChange={setType} />
        <Field
          label="Amount (₹)"
          htmlFor="pay-amount"
          hint={type === "salary" && target.pending > 0 ? `Still due: ${formatMoney(target.pending)}` : undefined}
          error={errors.amount}
        >
          <TextInput key={type} id="pay-amount" name="amount" type="number" inputMode="decimal" min="0" step="0.01" className="num" autoFocus defaultValue={suggested} invalid={Boolean(errors.amount)} />
        </Field>
        <SegmentedControl<PaymentMode> label="Paid by" value={mode} options={MODES} onChange={setMode} />
        <div className="pay-staff-dialog__row">
          <Field label="Paid on" htmlFor="pay-date" error={errors.paid_on}>
            <TextInput id="pay-date" name="paid_on" type="date" max={todayIso()} defaultValue={todayIso()} invalid={Boolean(errors.paid_on)} />
          </Field>
          <Field label="Note" htmlFor="pay-note" optional error={errors.note}>
            <TextInput id="pay-note" name="note" autoComplete="off" />
          </Field>
        </div>
        <div className="pay-staff-dialog__actions">
          <Button variant="secondary" onClick={() => onDone("")}>Cancel</Button>
          <Button type="submit" icon={Wallet} loading={save.isPending}>Save payment</Button>
        </div>
      </form>
    </Dialog>
  );
}
