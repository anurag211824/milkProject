import type { MilkRecord } from "@milk/shared";
import { Milk } from "lucide-react";
import { Chip } from "../../../components/ui/Chip";
import { DataTable, type Column } from "../../../components/ui/DataTable";
import { EmptyState } from "../../../components/ui/EmptyState";
import { formatDate, formatLitres } from "../../../lib/format";

const COLUMNS: Column<MilkRecord>[] = [
  { key: "date", header: "Day", primary: true, cell: (r) => `${formatDate(r.record_date)} · ${r.session === "morning" ? "Morning" : "Evening"}` },
  {
    key: "litres",
    header: "Litres",
    align: "end",
    cell: (r) => (r.quantity_liters === 0 ? <Chip tone={r.no_milk_reason?.toLowerCase().includes("dry") ? "info" : "danger"}>{r.no_milk_reason ?? "No milk"}</Chip> : <span className="num">{formatLitres(r.quantity_liters)}</span>),
  },
  { key: "by", header: "Recorded by", cell: (r) => r.recorded_by_name ?? "–" },
];

export function MilkTable({ rows }: { rows: readonly MilkRecord[] }) {
  if (rows.length === 0) return <EmptyState icon={Milk} title="No milk recorded yet" />;
  return <DataTable caption="Milk records" columns={COLUMNS} rows={rows} rowKey={(r) => r.id} />;
}
