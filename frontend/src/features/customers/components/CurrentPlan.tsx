import type { Plan } from "@milk/shared";
import { CalendarX, Pencil, Store, Truck } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { Chip } from "../../../components/ui/Chip";
import { formatDate, formatLitres, formatMoney } from "../../../lib/format";
import "./CurrentPlan.css";

const MODEL_LABEL = { monthly: "Billed monthly", weekly: "Billed weekly", occasionally: "Only sometimes" } as const;

/** Today's plan in plain words, with the two things people change: the plan, or stopping milk. */
export function CurrentPlan({ plan, canWrite, onChange, onEnd }: { plan: Plan | null; canWrite: boolean; onChange: () => void; onEnd: () => void }) {
  if (!plan) {
    return (
      <div className="current-plan current-plan--none">
        <p>No milk plan today, so this customer is not in the daily register.</p>
        {canWrite && <Button icon={Pencil} onClick={onChange}>Start a plan</Button>}
      </div>
    );
  }
  return (
    <div className="current-plan">
      <div className="current-plan__litres">
        <div>
          <span>Morning</span>
          <strong className="num">{formatLitres(plan.morning_qty)}</strong>
        </div>
        <div>
          <span>Evening</span>
          <strong className="num">{formatLitres(plan.evening_qty)}</strong>
        </div>
        <div>
          <span>Price</span>
          <strong className="num">{formatMoney(plan.price_agreed)}/L</strong>
        </div>
      </div>
      <div className="current-plan__chips">
        {plan.is_home_delivery ? (
          <Chip tone="info" icon={Truck}>Home delivery · {formatMoney(plan.delivery_charge_per_day)}/day</Chip>
        ) : (
          <Chip icon={Store}>Pickup at dairy</Chip>
        )}
        <Chip>{MODEL_LABEL[plan.model]}</Chip>
        <Chip>Since {formatDate(plan.start_date)}{plan.end_date ? `, until ${formatDate(plan.end_date)}` : ""}</Chip>
      </div>
      {canWrite && (
        <div className="current-plan__actions">
          <Button variant="secondary" icon={Pencil} onClick={onChange}>Change plan</Button>
          <Button variant="ghost" icon={CalendarX} onClick={onEnd}>Stop milk</Button>
        </div>
      )}
    </div>
  );
}
