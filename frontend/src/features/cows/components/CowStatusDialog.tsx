import type { Cow, CowStatus } from "@milk/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { useState } from "react";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { Field } from "../../../components/ui/Field";
import { TextInput } from "../../../components/ui/TextInput";
import { toApiError } from "../../../lib/apiError";
import { cowKeys, setCowStatus } from "../api/cows.api";
import "./CowDialogs.css";

const CHOICES: { value: CowStatus; label: string; hint: string }[] = [
  { value: "active", label: "Giving milk", hint: "Shows in the milking list" },
  { value: "dry", label: "Dry", hint: "Not milking for now (before calving)" },
  { value: "sold", label: "Sold", hint: "Final. Her history stays in the records" },
  { value: "dead", label: "Dead", hint: "Final. Her history stays in the records" },
];

/** Active and dry switch any time; sold and dead are final, so they ask for a note. */
export function CowStatusDialog({ cow, onDone }: { cow: Cow; onDone: (message: string) => void }) {
  const [status, setStatus] = useState<CowStatus>(cow.status);
  const [note, setNote] = useState("");
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: () => setCowStatus(cow.id, status, note || undefined),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: cowKeys.all });
      onDone(`${cow.name} is now marked ${CHOICES.find((c) => c.value === status)?.label.toLowerCase() ?? status}`);
    },
  });
  const final = status === "sold" || status === "dead";

  return (
    <Dialog open title={`${cow.name}: change status`} onClose={() => onDone("")}>
      <div className="cow-dialog">
        {save.isError && <Alert tone="danger" title={toApiError(save.error).message} />}
        <div className="cow-dialog__choices" role="group" aria-label="Status">
          {CHOICES.map((choice) => (
            <button key={choice.value} type="button" aria-pressed={status === choice.value} onClick={() => setStatus(choice.value)}>
              {choice.label}
              <span>{choice.hint}</span>
            </button>
          ))}
        </div>
        {final && (
          <Field label="Note (optional)" htmlFor="cow-status-note">
            <TextInput id="cow-status-note" value={note} onChange={(event) => setNote(event.target.value)} placeholder="For example: sold to Ramesh, Rs. 40,000" />
          </Field>
        )}
        <div className="cow-dialog__actions">
          <Button variant="secondary" onClick={() => onDone("")}>Cancel</Button>
          <Button icon={Save} variant={final ? "danger" : "primary"} loading={save.isPending} disabled={status === cow.status} onClick={() => save.mutate()}>
            Save
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
