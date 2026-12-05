import type { Customer } from "@milk/shared";
import { useFetcher } from "react-router";
import { Alert } from "../../../components/ui/Alert";
import { ConfirmDialog } from "../../../components/ui/ConfirmDialog";
import { isFailure } from "../../../lib/forms";
import { useFetcherDone } from "../../../lib/useFetcherDone";
import type { customerAction } from "../routes";

/** Mark inactive (kept for history, hidden from the register) or active again. */
export function StatusDialog({ customer, onDone }: { customer: Customer; onDone: (message: string) => void }) {
  const fetcher = useFetcher<typeof customerAction>();
  useFetcherDone(fetcher.state, fetcher.data, onDone);
  const activate = !customer.is_active;

  return (
    <ConfirmDialog
      open
      title={activate ? `Make ${customer.name} active again?` : `Mark ${customer.name} inactive?`}
      confirmLabel={activate ? "Make active" : "Mark inactive"}
      tone={activate ? "primary" : "danger"}
      busy={fetcher.state !== "idle"}
      onCancel={() => onDone("")}
      onConfirm={() => void fetcher.submit({ intent: "status", is_active: String(activate) }, { method: "post" })}
    >
      <p>
        {activate
          ? "They will appear in the daily register again if they have a milk plan."
          : "They leave the daily register. Their bills, payments and history are kept."}
      </p>
      {isFailure(fetcher.data) && <Alert tone="danger" title={fetcher.data.message} />}
    </ConfirmDialog>
  );
}
