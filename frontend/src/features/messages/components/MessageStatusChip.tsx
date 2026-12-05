import type { MessageStatus } from "@milk/shared";
import { Check, CheckCheck, CircleAlert, Clock, Eye } from "lucide-react";
import { Chip } from "../../../components/ui/Chip";

/** WhatsApp-style ticks in words: waiting, sent, delivered, read, failed. */
export function MessageStatusChip({ status }: { status: MessageStatus }) {
  if (status === "failed") return <Chip tone="danger" icon={CircleAlert}>Failed</Chip>;
  if (status === "read") return <Chip tone="success" icon={Eye}>Read</Chip>;
  if (status === "delivered") return <Chip tone="success" icon={CheckCheck}>Delivered</Chip>;
  if (status === "sent") return <Chip tone="info" icon={Check}>Sent</Chip>;
  return <Chip icon={Clock}>Waiting</Chip>;
}
