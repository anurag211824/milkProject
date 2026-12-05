import type { Plan } from "@milk/shared";
import { Save } from "lucide-react";
import { useFetcher } from "react-router";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { formatDate, todayIso } from "../../../lib/format";
import { isFailure } from "../../../lib/forms";
import { useFetcherDone } from "../../../lib/useFetcherDone";
import { planErrors } from "../planForm";
import type { customerAction } from "../routes";
import { PlanFields } from "./PlanFields";
import "./CustomerDialogs.css";

/** New price or litres from a date. The old plan ends the day before; past entries keep their price. */
export function ChangePlanDialog({ current, onDone }: { current: Plan | null; onDone: (message: string) => void }) {
  const fetcher = useFetcher<typeof customerAction>();
  const errors = isFailure(fetcher.data) ? planErrors(fetcher.data.fieldErrors) : {};
  useFetcherDone(fetcher.state, fetcher.data, onDone);

  return (
    <Dialog
      open
      title={current ? "Change milk plan" : "Start a milk plan"}
      description={current ? `Running since ${formatDate(current.start_date)}. Entries already saved keep their old price.` : undefined}
      onClose={() => onDone("")}
    >
      <fetcher.Form method="post" className="customer-dialog__form" noValidate>
        <input type="hidden" name="intent" value="change-plan" />
        <input type="hidden" name="close_previous" value={current ? "true" : "false"} />
        {isFailure(fetcher.data) && Object.keys(errors).length === 0 && <Alert tone="danger" title={fetcher.data.message} />}
        <PlanFields errors={errors} current={current} startDate={todayIso()} />
        <div className="customer-dialog__actions">
          <Button variant="secondary" onClick={() => onDone("")}>Cancel</Button>
          <Button type="submit" icon={Save} loading={fetcher.state !== "idle"}>Save plan</Button>
        </div>
      </fetcher.Form>
    </Dialog>
  );
}
