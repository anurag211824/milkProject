import type { Plan } from "@milk/shared";
import { CalendarX } from "lucide-react";
import { useFetcher } from "react-router";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { Field } from "../../../components/ui/Field";
import { TextInput } from "../../../components/ui/TextInput";
import { todayIso } from "../../../lib/format";
import { isFailure } from "../../../lib/forms";
import { useFetcherDone } from "../../../lib/useFetcherDone";
import type { customerAction } from "../routes";
import "./CustomerDialogs.css";

/** Ends the running plan; the customer then leaves the daily register after that day. */
export function EndPlanDialog({ plan, onDone }: { plan: Plan; onDone: (message: string) => void }) {
  const fetcher = useFetcher<typeof customerAction>();
  const errors = isFailure(fetcher.data) ? fetcher.data.fieldErrors : {};
  useFetcherDone(fetcher.state, fetcher.data, onDone);

  return (
    <Dialog open title="Stop milk" description="The customer stays in your records. You can start a new plan any time." onClose={() => onDone("")}>
      <fetcher.Form method="post" className="customer-dialog__form" noValidate>
        <input type="hidden" name="intent" value="close-plan" />
        <input type="hidden" name="plan_id" value={plan.id} />
        {isFailure(fetcher.data) && !errors.end_date && <Alert tone="danger" title={fetcher.data.message} />}
        <Field label="Last day of milk" htmlFor="end-date" error={errors.end_date}>
          <TextInput id="end-date" name="end_date" type="date" defaultValue={todayIso()} min={plan.start_date} invalid={Boolean(errors.end_date)} />
        </Field>
        <div className="customer-dialog__actions">
          <Button variant="secondary" onClick={() => onDone("")}>Cancel</Button>
          <Button type="submit" variant="danger" icon={CalendarX} loading={fetcher.state !== "idle"}>Stop milk</Button>
        </div>
      </fetcher.Form>
    </Dialog>
  );
}
