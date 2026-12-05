import { deliverySchema, deliverySummarySchema, type Delivery, type DeliverySummary, type Session } from "@milk/shared";
import { z } from "zod";
import { apiGet, apiSend } from "../../../lib/axios";

export type DeliveryTab = "home" | "pickup";

export function fetchDayList(tab: DeliveryTab, date: string, session: Session | undefined): Promise<Delivery[]> {
  const url = tab === "home" ? "/deliveries/today" : "/deliveries/pickups";
  return apiGet(url, z.array(deliverySchema), { params: { date, session } });
}

export const fetchDeliverySummary = (date: string): Promise<DeliverySummary> =>
  apiGet("/deliveries/summary", deliverySummarySchema, { params: { date } });

export const completeDelivery = (entryId: number, deliveredBy: number | undefined): Promise<Delivery> =>
  apiSend("patch", `/deliveries/${entryId}/complete`, deliveredBy === undefined ? {} : { delivered_by: deliveredBy }, deliverySchema);

export const confirmPickup = (entryId: number): Promise<Delivery> =>
  apiSend("patch", `/deliveries/${entryId}/pickup-confirm`, undefined, deliverySchema);
