import { createExpenseSchema, EXPENSE_CATEGORIES, type ExpenseCategory, type PaymentMode } from "@milk/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { Field } from "../../../components/ui/Field";
import { SegmentedControl } from "../../../components/ui/SegmentedControl";
import { TextInput } from "../../../components/ui/TextInput";
import { toApiError } from "../../../lib/apiError";
import { formatMoney, todayIso } from "../../../lib/format";
import { numberValue, textValue, validate } from "../../../lib/forms";
import { CowSelect } from "../../cows/components/CowSelect";
import { createExpense, expenseKeys } from "../api/expenses.api";
import { CATEGORY, COW_CATEGORIES } from "../expenseCategories";
import "./AddExpenseDialog.css";

const MODES = [{ value: "cash", label: "Cash" }, { value: "upi", label: "UPI" }, { value: "bank", label: "Bank" }] as const;

/** Pick what it was for (one big button), type the amount, save. Date and cash are filled in. */
export function AddExpenseDialog({ canSeeCows, onDone }: { canSeeCows: boolean; onDone: (message: string) => void }) {
  const [category, setCategory] = useState<ExpenseCategory | null>(null);
  const [mode, setMode] = useState<PaymentMode>("cash");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: createExpense,
    onSuccess: async (expense) => {
      await queryClient.invalidateQueries({ queryKey: expenseKeys.all });
      onDone(`${CATEGORY[expense.category].label}: ${formatMoney(expense.amount)} saved`);
    },
    onError: (error) => setErrors({ ...toApiError(error).fieldErrors }),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const cow = textValue(form, "cow_id");
    const checked = validate(createExpenseSchema, {
      expense_date: textValue(form, "expense_date"), category: category ?? undefined, amount: numberValue(form, "amount"),
      cow_id: cow ? Number(cow) : undefined, mode, note: textValue(form, "note"),
    });
    if (!("data" in checked)) return setErrors(checked.fieldErrors);
    setErrors({});
    save.mutate(checked.data);
  }

  const failure = save.isError && Object.keys(errors).length === 0 ? toApiError(save.error).message : null;
  return (
    <Dialog open title="Add an expense" description="Staff salary goes in Payroll, not here." onClose={() => onDone("")}>
      <form className="add-expense-dialog" onSubmit={submit} noValidate>
        {failure && <Alert tone="danger" title={failure} />}
        <fieldset className="add-expense-dialog__categories">
          <legend>What was it for?</legend>
          {EXPENSE_CATEGORIES.map((value) => {
            const { label, hint, icon: Icon } = CATEGORY[value];
            return (
              <button key={value} type="button" aria-pressed={category === value} onClick={() => setCategory(value)}>
                <Icon aria-hidden="true" size={22} />
                <strong>{label}</strong>
                <span>{hint}</span>
              </button>
            );
          })}
          {errors.category && <p className="add-expense-dialog__error" role="alert">Choose what the money was for</p>}
        </fieldset>
        <div className="add-expense-dialog__row">
          <Field label="Amount (₹)" htmlFor="expense-amount" error={errors.amount}>
            <TextInput id="expense-amount" name="amount" type="number" inputMode="decimal" min="0" step="0.01" className="num" invalid={Boolean(errors.amount)} />
          </Field>
          <Field label="Date" htmlFor="expense-date" error={errors.expense_date}>
            <TextInput id="expense-date" name="expense_date" type="date" max={todayIso()} defaultValue={todayIso()} invalid={Boolean(errors.expense_date)} />
          </Field>
        </div>
        <SegmentedControl<PaymentMode> label="Paid by" value={mode} options={MODES} onChange={setMode} />
        {canSeeCows && category !== null && COW_CATEGORIES.includes(category) && (
          <Field label="For which cow?" htmlFor="expense-cow" optional error={errors.cow_id}>
            <CowSelect id="expense-cow" name="cow_id" herdLabel="The whole herd" />
          </Field>
        )}
        <Field label="Note" htmlFor="expense-note" optional error={errors.note}>
          <TextInput id="expense-note" name="note" autoComplete="off" placeholder="For example: 10 bags of cattle feed" invalid={Boolean(errors.note)} />
        </Field>
        <div className="add-expense-dialog__actions">
          <Button variant="secondary" onClick={() => onDone("")}>Cancel</Button>
          <Button type="submit" icon={Save} loading={save.isPending}>Save expense</Button>
        </div>
      </form>
    </Dialog>
  );
}
