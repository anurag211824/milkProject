import type { MilkRecord } from "@milk/shared";
import { Save, Trash2 } from "lucide-react";
import { useState } from "react";
import { useFetcher } from "react-router";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { SegmentedControl } from "../../../components/ui/SegmentedControl";
import { Stepper } from "../../../components/ui/Stepper";
import { isFailure } from "../../../lib/forms";
import { useFetcherDone } from "../../../lib/useFetcherDone";
import type { milkAction } from "../routes";
import { NO_MILK_REASONS } from "./milkDraft";
import "./EditMilkDialog.css";

/** Fix a saved milking: litres or the no-milk reason. Supervisors can also remove it. */
export function EditMilkDialog({ record, canDelete, onDone }: { record: MilkRecord; canDelete: boolean; onDone: (message: string) => void }) {
  const fetcher = useFetcher<typeof milkAction>();
  const [milked, setMilked] = useState(record.quantity_liters > 0);
  const [quantity, setQuantity] = useState(record.quantity_liters > 0 ? record.quantity_liters : 5);
  const [reason, setReason] = useState(record.no_milk_reason ?? NO_MILK_REASONS[0]);
  useFetcherDone(fetcher.state, fetcher.data, onDone);
  type Intent =
    | { intent: "delete"; id: number }
    | { intent: "update"; id: number; changes: { quantity_liters: number; no_milk_reason?: string } };
  const send = (body: Intent) => void fetcher.submit(body, { method: "post", encType: "application/json" });

  return (
    <Dialog open title={record.cow_name} description={`${record.session === "morning" ? "Morning" : "Evening"} milking`} onClose={() => onDone("")}>
      <div className="edit-milk">
        {isFailure(fetcher.data) && <Alert tone="danger" title={fetcher.data.message} />}
        <SegmentedControl label="Milked?" value={milked ? "yes" : "no"} options={[{ value: "yes", label: "Milked" }, { value: "no", label: "No milk" }]} onChange={(v) => setMilked(v === "yes")} />
        {milked ? (
          <Stepper label="Litres" value={quantity} step={0.5} max={60} onChange={setQuantity} />
        ) : (
          <select className="ui-input" value={reason} onChange={(event) => setReason(event.target.value)} aria-label="Why no milk?">
            {NO_MILK_REASONS.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        )}
        <div className="edit-milk__actions">
          {canDelete && <Button variant="ghost" icon={Trash2} onClick={() => send({ intent: "delete", id: record.id })}>Remove</Button>}
          <Button
            icon={Save}
            loading={fetcher.state !== "idle"}
            onClick={() => send({ intent: "update", id: record.id, changes: milked ? { quantity_liters: quantity } : { quantity_liters: 0, no_milk_reason: reason } })}
          >
            Save
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
