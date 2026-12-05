import { Minus, Plus } from "lucide-react";
import "./Stepper.css";

export interface StepperProps {
  value: number;
  onChange: (value: number) => void;
  label: string;
  step?: number;
  min?: number;
  max?: number;
  unit?: string;
  disabled?: boolean;
  /** Form field name, so the value is submitted with a surrounding <form>. */
  name?: string;
  id?: string;
}

/** Round to 3 decimals so repeated +0.25 never drifts (0.1 + 0.2 problems). */
function clean(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/** Big − / + buttons around a number: easy with wet hands. The number can also be typed. */
export function Stepper({ value, onChange, label, step = 0.25, min = 0, max = 100, unit = "L", disabled = false, name, id }: StepperProps) {
  const set = (next: number) => onChange(clean(Math.min(max, Math.max(min, next))));
  return (
    <div className="ui-stepper" data-disabled={disabled || undefined}>
      <button type="button" onClick={() => set(value - step)} disabled={disabled || value <= min} aria-label={`Less ${label}`}>
        <Minus aria-hidden="true" size={20} />
      </button>
      <label className="ui-stepper__value">
        <span className="visually-hidden">{label}</span>
        <input
          id={id}
          name={name}
          type="number"
          inputMode="decimal"
          step={step}
          min={min}
          max={max}
          value={Number.isFinite(value) ? value : 0}
          disabled={disabled}
          onChange={(event) => {
            const parsed = Number(event.target.value);
            if (Number.isFinite(parsed)) set(parsed);
          }}
          className="num"
        />
        <span aria-hidden="true">{unit}</span>
      </label>
      <button type="button" onClick={() => set(value + step)} disabled={disabled || value >= max} aria-label={`More ${label}`}>
        <Plus aria-hidden="true" size={20} />
      </button>
    </div>
  );
}
