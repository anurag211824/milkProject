import type { Delivery } from "@milk/shared";
import { Check, IndianRupee, MapPin, MessageCircle, Moon, Phone, Sun } from "lucide-react";
import { formatLitres } from "../../../lib/format";
import "./DeliveryCard.css";

const TIME = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/** One stop: who, where, how much, and one big button. */
export function DeliveryCard({ delivery, actionLabel, onAction, canAct, index, onMoney }: {
  delivery: Delivery;
  actionLabel: string;
  onAction: () => void;
  canAct: boolean;
  index: number;
  /** Shown when the user may record money collected at the door. */
  onMoney?: (() => void) | undefined;
}) {
  const done = delivery.state === "done";
  const when = delivery.fulfillment_mode === "home_delivery" ? delivery.delivered_at : delivery.pickup_confirmed_at;

  return (
    <li className="delivery-card" data-done={done || undefined} style={{ "--row-index": Math.min(index, 15) }}>
      <div className="delivery-card__who">
        <span className="delivery-card__session">
          {delivery.session === "morning" ? <Sun aria-hidden="true" size={16} /> : <Moon aria-hidden="true" size={16} />}
          {delivery.session === "morning" ? "Morning" : "Evening"}
        </span>
        <strong>{delivery.customer_name}</strong>
        <span className="delivery-card__address">
          <MapPin aria-hidden="true" size={16} /> {delivery.address}
        </span>
        <span className="delivery-card__links">
          <a href={`tel:${delivery.whatsapp_no}`}><Phone aria-hidden="true" size={16} /> Call</a>
          <a href={`https://wa.me/91${delivery.whatsapp_no}`} target="_blank" rel="noreferrer"><MessageCircle aria-hidden="true" size={16} /> WhatsApp</a>
          {onMoney && (
            <button type="button" onClick={onMoney}><IndianRupee aria-hidden="true" size={16} /> Money</button>
          )}
        </span>
      </div>
      <div className="delivery-card__qty num">{formatLitres(delivery.milk_quantity)}</div>
      {done ? (
        <p className="delivery-card__done">
          <span className="delivery-card__tick"><Check aria-hidden="true" size={20} strokeWidth={3} /></span>
          Done{when ? ` at ${TIME.format(new Date(when))}` : ""}
          {delivery.delivered_by_name && delivery.fulfillment_mode === "home_delivery" ? ` by ${delivery.delivered_by_name}` : ""}
        </p>
      ) : (
        canAct && (
          <button type="button" className="delivery-card__action" onClick={onAction}>
            <Check aria-hidden="true" size={22} strokeWidth={3} /> {actionLabel}
          </button>
        )
      )}
    </li>
  );
}
