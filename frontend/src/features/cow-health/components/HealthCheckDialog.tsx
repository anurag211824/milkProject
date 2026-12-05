import { createHealthRecordSchema, type HealthStatus } from "@milk/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { Field } from "../../../components/ui/Field";
import { SegmentedControl } from "../../../components/ui/SegmentedControl";
import { TextArea } from "../../../components/ui/TextArea";
import { TextInput } from "../../../components/ui/TextInput";
import { toApiError } from "../../../lib/apiError";
import { addDaysIso } from "../../../lib/dates";
import { todayIso } from "../../../lib/format";
import { numberValue, textValue, validate } from "../../../lib/forms";
import { cowKeys } from "../../cows/api/cows.api";
import { CowSelect } from "../../cows/components/CowSelect";
import { createHealthRecord, healthKeys } from "../api/health.api";
import "./HealthCheckDialog.css";

const STATUSES = [
  { value: "healthy", label: "Healthy" },
  { value: "sick", label: "Sick" },
  { value: "under_treatment", label: "Treating" },
  { value: "recovered", label: "Recovered" },
] as const;

/** One check: which cow, how she is, what was done, and when to look again (quick buttons). */
export function HealthCheckDialog({ cowId, onDone }: { cowId?: number; onDone: (message: string) => void }) {
  const [status, setStatus] = useState<HealthStatus>("healthy");
  const [next, setNext] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const queryClient = useQueryClient();
  const today = todayIso();
  const save = useMutation({
    mutationFn: createHealthRecord,
    onSuccess: async (record) => {
      await Promise.all([queryClient.invalidateQueries({ queryKey: healthKeys.all }), queryClient.invalidateQueries({ queryKey: cowKeys.all })]);
      onDone(`Check saved for ${record.cow_name}`);
    },
    onError: (error) => setErrors({ ...toApiError(error).fieldErrors }),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const checked = validate(createHealthRecordSchema, {
      cow_id: numberValue(form, "cow_id"), checked_on: textValue(form, "checked_on"), health_status: status,
      problem: textValue(form, "problem"), treatment: textValue(form, "treatment"), cost: numberValue(form, "cost"), next_checkup: next || undefined,
    });
    if (!("data" in checked)) return setErrors(checked.fieldErrors);
    setErrors({});
    save.mutate(checked.data);
  }

  const failure = save.isError && Object.keys(errors).length === 0 ? toApiError(save.error).message : null;
  return (
    <Dialog open title="Record a health check" onClose={() => onDone("")}>
      <form className="health-check" onSubmit={submit} noValidate>
        {failure && <Alert tone="danger" title={failure} />}
        <Field label="Cow" htmlFor="check-cow" error={errors.cow_id}>
          <CowSelect id="check-cow" name="cow_id" defaultValue={cowId ? String(cowId) : ""} />
        </Field>
        <Field label="How is she?" htmlFor="check-status">
          <SegmentedControl label="How is she?" value={status} options={STATUSES} onChange={setStatus} />
        </Field>
        <Field label="Problem" htmlFor="check-problem" optional>
          <TextArea id="check-problem" name="problem" rows={2} placeholder="For example: not eating, fever" />
        </Field>
        <Field label="Treatment" htmlFor="check-treatment" optional>
          <TextArea id="check-treatment" name="treatment" rows={2} placeholder="Medicine or care given" />
        </Field>
        <div className="health-check__row">
          <Field label="Checked on" htmlFor="check-date" error={errors.checked_on}>
            <TextInput id="check-date" name="checked_on" type="date" defaultValue={today} max={today} />
          </Field>
          <Field label="Cost (₹)" htmlFor="check-cost" optional error={errors.cost}>
            <TextInput id="check-cost" name="cost" type="number" inputMode="decimal" min="0" className="num" />
          </Field>
        </div>
        <Field label="Next checkup" htmlFor="check-next" optional error={errors.next_checkup}>
          <div className="health-check__next">
            {[3, 7, 14, 30].map((days) => (
              <button key={days} type="button" aria-pressed={next === addDaysIso(today, days)} onClick={() => setNext(addDaysIso(today, days))}>
                In {days} days
              </button>
            ))}
            <TextInput id="check-next" type="date" value={next} min={today} onChange={(event) => setNext(event.target.value)} />
          </div>
        </Field>
        <div className="health-check__actions">
          <Button variant="secondary" onClick={() => onDone("")}>Cancel</Button>
          <Button type="submit" icon={Save} loading={save.isPending}>Save check</Button>
        </div>
      </form>
    </Dialog>
  );
}
