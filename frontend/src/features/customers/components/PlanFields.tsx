import type { Plan } from "@milk/shared";
import { useState } from "react";
import { describedBy } from "../../../components/ui/describedBy";
import { Field } from "../../../components/ui/Field";
import { SegmentedControl } from "../../../components/ui/SegmentedControl";
import { Select } from "../../../components/ui/Select";
import { Stepper } from "../../../components/ui/Stepper";
import { TextInput } from "../../../components/ui/TextInput";
import { todayIso } from "../../../lib/format";
import "./PlanFields.css";

const MODELS = [
  { value: "monthly", label: "Every day, billed monthly" },
  { value: "weekly", label: "Every day, billed weekly" },
  { value: "occasionally", label: "Only sometimes" },
] as const;

type Delivery = "home_delivery" | "pickup";

/** Milk plan inputs (named plan.*), pre-filled from the current plan or sensible defaults. */
export function PlanFields({ errors, current, startDate }: { errors: Record<string, string>; current?: Plan | null; startDate?: string }) {
  const [delivery, setDelivery] = useState<Delivery>(current && !current.is_home_delivery ? "pickup" : "home_delivery");
  const [morning, setMorning] = useState(current?.morning_qty ?? 1);
  const [evening, setEvening] = useState(current?.evening_qty ?? 0);
  const priceHint = "Rupees for one litre";

  return (
    <div className="plan-fields">
      <input type="hidden" name="plan.delivery" value={delivery} />
      <div className="plan-fields__question">
        <p aria-hidden="true">How do they get milk?</p>
        <SegmentedControl<Delivery>
          label="How do they get milk?"
          value={delivery}
          options={[{ value: "home_delivery", label: "Home delivery" }, { value: "pickup", label: "Pickup at dairy" }]}
          onChange={setDelivery}
        />
      </div>
      <div className="plan-fields__litres">
        <Field label="Morning litres" htmlFor="plan-morning" error={errors.morning_qty}>
          <Stepper id="plan-morning" name="plan.morning_qty" label="Morning litres" value={morning} onChange={setMorning} />
        </Field>
        <Field label="Evening litres" htmlFor="plan-evening" error={errors.evening_qty}>
          <Stepper id="plan-evening" name="plan.evening_qty" label="Evening litres" value={evening} onChange={setEvening} />
        </Field>
      </div>
      <div className="plan-fields__row">
        <Field label="Price per litre (₹)" htmlFor="plan-price" hint={priceHint} error={errors.price_agreed}>
          <TextInput
            id="plan-price"
            name="plan.price_agreed"
            type="number"
            inputMode="decimal"
            step="0.5"
            min="0"
            defaultValue={current?.price_agreed ?? 60}
            className="num"
            invalid={Boolean(errors.price_agreed)}
            aria-describedby={describedBy("plan-price", errors.price_agreed, priceHint)}
          />
        </Field>
        {delivery === "home_delivery" && (
          <Field label="Delivery charge per day (₹)" htmlFor="plan-charge" error={errors.delivery_charge_per_day}>
            <TextInput
              id="plan-charge"
              name="plan.delivery_charge_per_day"
              type="number"
              inputMode="decimal"
              step="1"
              min="0"
              defaultValue={current?.delivery_charge_per_day ?? 5}
              className="num"
              invalid={Boolean(errors.delivery_charge_per_day)}
            />
          </Field>
        )}
      </div>
      <div className="plan-fields__row">
        <Field label="How often" htmlFor="plan-model" error={errors.model}>
          <Select id="plan-model" name="plan.model" options={MODELS} defaultValue={current?.model ?? "monthly"} />
        </Field>
        <Field label="Starts on" htmlFor="plan-start" error={errors.start_date}>
          <TextInput
            id="plan-start"
            name="plan.start_date"
            type="date"
            defaultValue={startDate ?? todayIso()}
            invalid={Boolean(errors.start_date)}
          />
        </Field>
      </div>
    </div>
  );
}
