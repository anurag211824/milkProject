import type { Plan } from "@milk/shared";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Milk } from "lucide-react";
import { Chip } from "../../../components/ui/Chip";
import { DataTable, type Column } from "../../../components/ui/DataTable";
import { EmptyState } from "../../../components/ui/EmptyState";
import { formatDate, formatLitres, formatMoney } from "../../../lib/format";
import { customerPlansQuery } from "../api/customers.queries";

const PLAN_COLUMNS: Column<Plan>[] = [
  { key: "period", header: "Period", primary: true, cell: (p) => `${formatDate(p.start_date)} – ${p.end_date ? formatDate(p.end_date) : "now"}` },
  { key: "litres", header: "Litres", cell: (p) => `${formatLitres(p.morning_qty)} + ${formatLitres(p.evening_qty)}` },
  { key: "price", header: "Price", align: "end", cell: (p) => <span className="num">{formatMoney(p.price_agreed)}/L</span> },
  { key: "how", header: "Gets milk by", cell: (p) => (p.is_home_delivery ? `Home (${formatMoney(p.delivery_charge_per_day)}/day)` : "Pickup") },
  { key: "now", header: "Today", cell: (p) => (p.is_active_today ? <Chip tone="success">Current</Chip> : "") },
];

export function PlansTab({ id }: { id: number }) {
  const { data } = useSuspenseQuery(customerPlansQuery(id));
  if (data.rows.length === 0) return <EmptyState icon={Milk} title="No plans yet">Start a plan from the Overview tab.</EmptyState>;
  return <DataTable caption="Plan history" columns={PLAN_COLUMNS} rows={data.rows} rowKey={(p) => p.id} />;
}
