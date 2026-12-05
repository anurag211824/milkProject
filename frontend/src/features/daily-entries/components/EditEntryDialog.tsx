import type { Entry } from "@milk/shared";
import { Save, Trash2 } from "lucide-react";
import { useState } from "react";
import { useFetcher } from "react-router";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { SegmentedControl } from "../../../components/ui/SegmentedControl";
import { Stepper } from "../../../components/ui/Stepper";
import { formatMoney } from "../../../lib/format";
import { isFailure } from "../../../lib/forms";
import { useFetcherDone } from "../../../lib/useFetcherDone";
import type { registerAction } from "../routes";
import "./EntryDialogs.css";

/** Fix a saved (unbilled) entry: litres, took milk / absent, or remove it. */
export function EditEntryDialog({ entry, onDone }: { entry: Entry; onDone: (message: string) => void }) {
  const fetcher = useFetcher<typeof registerAction>();
  const [status, setStatus] = useState(entry.status);
  const [quantity, setQuantity] = useState(entry.status === "absent" ? 1 : entry.milk_quantity);
  const [confirmDelete, setConfirmDelete] = useState(false);
  useFetcherDone(fetcher.state, fetcher.data, onDone);
  const busy = fetcher.state !== "idle";

  const save = () =>
    void fetcher.submit(
      { intent: "update", id: entry.id, changes: status === "absent" ? { status } : { status, milk_quantity: quantity } },
      { method: "post", encType: "application/json" },
    );
  const remove = () => void fetcher.submit({ intent: "delete", id: entry.id }, { method: "post", encType: "application/json" });

  return (
    <Dialog open title={entry.customer_name} description={`${entry.session === "morning" ? "Morning" : "Evening"} entry`} onClose={() => onDone("")}>
      <div className="entry-dialog">
        {isFailure(fetcher.data) && <Alert tone="danger" title={fetcher.data.message} />}
        <SegmentedControl
          label="Milk taken?"
          value={status}
          options={[{ value: "present", label: "Took milk" }, { value: "absent", label: "Absent" }]}
          onChange={setStatus}
        />
        {status === "present" && (
          <div className="entry-dialog__quantity">
            <Stepper label="Litres" value={quantity} onChange={setQuantity} />
            <span className="num">≈ {formatMoney(Math.round(quantity * entry.rate_at_time * 100) / 100)}</span>
          </div>
        )}
        {confirmDelete ? (
          <div className="entry-dialog__confirm">
            <p>Remove this entry completely?</p>
            <Button variant="secondary" onClick={() => setConfirmDelete(false)} disabled={busy}>Keep it</Button>
            <Button variant="danger" icon={Trash2} onClick={remove} loading={busy}>Remove</Button>
          </div>
        ) : (
          <div className="entry-dialog__actions">
            <Button variant="ghost" icon={Trash2} onClick={() => setConfirmDelete(true)}>Remove</Button>
            <Button icon={Save} onClick={save} loading={busy}>Save</Button>
          </div>
        )}
      </div>
    </Dialog>
  );
}
