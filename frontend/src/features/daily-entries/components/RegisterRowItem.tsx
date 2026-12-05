import type { RegisterRow } from "@milk/shared";
import { CircleCheck, Lock, Pencil, Store, Truck } from "lucide-react";
import { Chip } from "../../../components/ui/Chip";
import { Stepper } from "../../../components/ui/Stepper";
import { formatLitres, formatMoney } from "../../../lib/format";
import "./RegisterRowItem.css";

export type DraftChoice = "took" | "absent" | "later";

export interface Draft {
  choice: DraftChoice;
  quantity: number;
}

const CHOICES: { value: DraftChoice; label: string }[] = [
  { value: "took", label: "Took milk" },
  { value: "absent", label: "Absent" },
  { value: "later", label: "Not yet" },
];

/** One customer in the register: saved (with a tick) or waiting to be saved (with quick choices). */
export function RegisterRowItem({ row, draft, error, canWrite, onDraft, onEdit, index }: {
  row: RegisterRow;
  draft: Draft;
  error?: string | undefined;
  canWrite: boolean;
  onDraft: (draft: Draft) => void;
  onEdit: () => void;
  index: number;
}) {
  const entry = row.entry;
  const how = row.is_home_delivery ? <Chip tone="info" icon={Truck}>Home</Chip> : <Chip icon={Store}>Pickup</Chip>;

  return (
    <li className="register-row" data-state={entry ? "saved" : draft.choice} data-error={error ? "true" : undefined} style={{ "--row-index": Math.min(index, 15) }}>
      <div className="register-row__who">
        <strong>{row.customer_name}</strong>
        <span>{row.address} · <span className="num">{row.whatsapp_no}</span></span>
        <span className="register-row__chips">
          {how}
          <span className="register-row__plan num">Usual {formatLitres(row.planned_qty)}</span>
        </span>
      </div>
      {entry ? (
        <div className="register-row__saved">
          {entry.status === "absent" ? (
            <Chip tone="danger">Absent</Chip>
          ) : (
            <span className="register-row__done num">
              <CircleCheck aria-hidden="true" size={20} />
              {formatLitres(entry.milk_quantity)} · {formatMoney(entry.amount)}
            </span>
          )}
          {entry.bill_id ? (
            <Chip icon={Lock}>Billed</Chip>
          ) : (
            canWrite && (
              <button type="button" className="register-row__edit" onClick={onEdit} aria-label={`Change ${row.customer_name}'s entry`}>
                <Pencil aria-hidden="true" size={18} /> Change
              </button>
            )
          )}
        </div>
      ) : canWrite ? (
        <div className="register-row__input">
          <div className="register-row__choices" role="radiogroup" aria-label={`${row.customer_name}: milk taken?`}>
            {CHOICES.map((choice) => (
              <button
                key={choice.value}
                type="button"
                role="radio"
                aria-checked={draft.choice === choice.value}
                data-choice={choice.value}
                onClick={() => onDraft({ ...draft, choice: choice.value })}
              >
                {choice.label}
              </button>
            ))}
          </div>
          {draft.choice === "took" && (
            <Stepper label={`${row.customer_name} litres`} value={draft.quantity} onChange={(quantity) => onDraft({ ...draft, quantity })} />
          )}
        </div>
      ) : (
        <Chip tone="accent">Not entered yet</Chip>
      )}
      {error && <p className="register-row__error" role="alert">{error}</p>}
    </li>
  );
}
