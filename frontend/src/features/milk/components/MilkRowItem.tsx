import type { MilkSheet } from "@milk/shared";
import { CircleCheck, Pencil } from "lucide-react";
import { Chip } from "../../../components/ui/Chip";
import { Stepper } from "../../../components/ui/Stepper";
import { formatLitres } from "../../../lib/format";
import { CowStatusChip } from "../../cows/components/cowLabels";
import { NO_MILK_REASONS, type MilkDraft } from "./milkDraft";
import "./MilkRowItem.css";

/** One cow: saved (tick) or quick choices with big litres buttons. */
export function MilkRowItem({ row, draft, error, canWrite, canEdit, onDraft, onEdit, index }: {
  row: MilkSheet["rows"][number];
  draft: MilkDraft;
  error?: string | undefined;
  canWrite: boolean;
  canEdit: boolean;
  onDraft: (draft: MilkDraft) => void;
  onEdit: () => void;
  index: number;
}) {
  const record = row.record;
  return (
    <li className="milk-row" data-state={record ? "saved" : draft.choice} data-error={error ? "true" : undefined} style={{ "--row-index": Math.min(index, 15) }}>
      <div className="milk-row__who">
        <strong>{row.cow_name}</strong>
        <span>{row.breed}</span>
        {row.status !== "active" && <CowStatusChip status={row.status} />}
      </div>
      {record ? (
        <div className="milk-row__saved">
          {record.quantity_liters === 0 ? (
            <Chip tone={record.no_milk_reason === "Dry period" ? "info" : "danger"}>{record.no_milk_reason ?? "No milk"}</Chip>
          ) : (
            <span className="milk-row__done num"><CircleCheck aria-hidden="true" size={20} /> {formatLitres(record.quantity_liters)}</span>
          )}
          {canEdit && (
            <button type="button" className="milk-row__edit" onClick={onEdit}><Pencil aria-hidden="true" size={16} /> Change</button>
          )}
        </div>
      ) : canWrite ? (
        <div className="milk-row__input">
          <div className="milk-row__choices" role="radiogroup" aria-label={`${row.cow_name}: milk`}>
            {(["milk", "none", "later"] as const).map((choice) => (
              <button key={choice} type="button" role="radio" aria-checked={draft.choice === choice} data-choice={choice} onClick={() => onDraft({ ...draft, choice })}>
                {choice === "milk" ? "Milked" : choice === "none" ? "No milk" : "Not yet"}
              </button>
            ))}
          </div>
          {draft.choice === "milk" && (
            <Stepper label={`${row.cow_name} litres`} value={draft.quantity} step={0.5} max={60} onChange={(quantity) => onDraft({ ...draft, quantity })} />
          )}
          {draft.choice === "none" && (
            <select className="ui-input milk-row__reason" value={draft.reason} onChange={(event) => onDraft({ ...draft, reason: event.target.value })} aria-label="Why no milk?">
              {NO_MILK_REASONS.map((reason) => <option key={reason} value={reason}>{reason}</option>)}
            </select>
          )}
        </div>
      ) : (
        <Chip tone="accent">Not recorded yet</Chip>
      )}
      {error && <p className="milk-row__error" role="alert">{error}</p>}
    </li>
  );
}
