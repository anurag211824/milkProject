import type { HealthRecord } from "@milk/shared";
import { Stethoscope } from "lucide-react";
import { Link } from "react-router";
import { Chip } from "../../../components/ui/Chip";
import { DataTable, type Column } from "../../../components/ui/DataTable";
import { EmptyState } from "../../../components/ui/EmptyState";
import { formatDate, formatMoney } from "../../../lib/format";
import { HealthChip } from "../../cows/components/cowLabels";

/** Health checks with what was wrong, what was done, and when to look again. */
export function HealthTable({ rows, showCow = true, empty = "No health checks yet" }: { rows: readonly HealthRecord[]; showCow?: boolean; empty?: string }) {
  const columns: Column<HealthRecord>[] = [
    ...(showCow ? [{ key: "cow", header: "Cow", primary: true, cell: (r: HealthRecord) => <Link to={`/cows/${r.cow_id}`}>{r.cow_name}</Link> }] : []),
    { key: "date", header: "Checked", primary: !showCow, cell: (r) => formatDate(r.checked_on) },
    { key: "status", header: "Health", cell: (r) => <HealthChip status={r.health_status} /> },
    { key: "problem", header: "Problem / treatment", cell: (r) => [r.problem, r.treatment].filter(Boolean).join(" → ") || "–" },
    { key: "vet", header: "Vet", cell: (r) => r.vet_name ?? "–" },
    { key: "cost", header: "Cost", align: "end", cell: (r) => (r.cost === null ? "–" : <span className="num">{formatMoney(r.cost)}</span>) },
    {
      key: "next",
      header: "Next check",
      cell: (r) => (r.next_checkup ? (r.checkup_overdue ? <Chip tone="danger">{formatDate(r.next_checkup)} (late)</Chip> : formatDate(r.next_checkup)) : "–"),
    },
  ];
  if (rows.length === 0) return <EmptyState icon={Stethoscope} title={empty} />;
  return <DataTable caption="Health checks" columns={columns} rows={rows} rowKey={(r) => r.id} />;
}
