import type { Delivery } from "@milk/shared";
import { Truck } from "lucide-react";
import { Link } from "react-router";
import { DataTable, type Column } from "../../../components/ui/DataTable";
import { EmptyState } from "../../../components/ui/EmptyState";
import { formatDate, formatLitres } from "../../../lib/format";

const SESSION = { morning: "Morning", evening: "Evening" } as const;
const TIME = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/** Deliveries a person has completed, newest first. */
export function DeliveryHistoryTable({ rows }: { rows: readonly Delivery[] }) {
  const columns: Column<Delivery>[] = [
    { key: "date", header: "Date", cell: (d) => `${formatDate(d.entry_date)} · ${SESSION[d.session]}` },
    { key: "who", header: "Customer", primary: true, cell: (d) => <Link to={`/customers/${d.customer_id}`}>{d.customer_name}</Link> },
    { key: "litres", header: "Milk", align: "end", cell: (d) => <span className="num">{formatLitres(d.milk_quantity)}</span> },
    { key: "at", header: "Delivered at", cell: (d) => (d.delivered_at ? TIME.format(new Date(d.delivered_at)) : "–") },
  ];
  if (rows.length === 0) return <EmptyState icon={Truck} title="No deliveries yet" />;
  return <DataTable caption="Deliveries" columns={columns} rows={rows} rowKey={(d) => d.id} />;
}
