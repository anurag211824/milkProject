import type { Bill } from "@milk/shared";
import { Ban, CircleCheck, CircleDashed, CircleDot, Clock, Layers } from "lucide-react";
import { Chip } from "../../../components/ui/Chip";

/** One chip per bill state, each with its own icon so colour is never the only signal. */
export function BillStatusChip({ bill }: { bill: Pick<Bill, "bill_status" | "is_overdue" | "is_superseded"> }) {
  if (bill.bill_status === "cancelled") return <Chip icon={Ban}>Cancelled</Chip>;
  if (bill.bill_status === "paid") return <Chip tone="success" icon={CircleCheck}>Paid</Chip>;
  if (bill.is_superseded) return <Chip tone="info" icon={Layers}>Moved to next bill</Chip>;
  if (bill.is_overdue) return <Chip tone="danger" icon={Clock}>Overdue</Chip>;
  if (bill.bill_status === "partial") return <Chip tone="warning" icon={CircleDot}>Part paid</Chip>;
  return <Chip tone="accent" icon={CircleDashed}>Unpaid</Chip>;
}
