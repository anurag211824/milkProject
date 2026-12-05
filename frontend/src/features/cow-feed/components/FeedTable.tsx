import type { FeedRecord } from "@milk/shared";
import { Trash2, Wheat } from "lucide-react";
import { Link } from "react-router";
import { Button } from "../../../components/ui/Button";
import { DataTable, type Column } from "../../../components/ui/DataTable";
import { EmptyState } from "../../../components/ui/EmptyState";
import { formatDate, formatMoney, formatNumber } from "../../../lib/format";

/** Feed given, per cow or the whole herd. */
export function FeedTable({ rows, onDelete, showCow = true }: { rows: readonly FeedRecord[]; onDelete?: ((record: FeedRecord) => void) | undefined; showCow?: boolean }) {
  const columns: Column<FeedRecord>[] = [
    { key: "date", header: "Date", primary: !showCow, cell: (r) => formatDate(r.feed_date) },
    ...(showCow
      ? [{ key: "who", header: "For", primary: true, cell: (r: FeedRecord) => (r.cow_id ? <Link to={`/cows/${r.cow_id}`}>{r.cow_name}</Link> : "Whole herd") }]
      : []),
    { key: "type", header: "Feed", cell: (r) => r.feed_type },
    { key: "kg", header: "Quantity", align: "end", cell: (r) => <span className="num">{formatNumber(r.quantity_kg)} kg</span> },
    { key: "cost", header: "Cost", align: "end", cell: (r) => (r.cost === null ? "–" : <span className="num">{formatMoney(r.cost)}</span>) },
    { key: "by", header: "Recorded by", cell: (r) => r.recorded_by_name ?? "–" },
    ...(onDelete
      ? [{ key: "delete", header: "", align: "end" as const, cell: (r: FeedRecord) => <Button variant="ghost" icon={Trash2} onClick={() => onDelete(r)} aria-label={`Delete ${r.feed_type} on ${formatDate(r.feed_date)}`} /> }]
      : []),
  ];
  if (rows.length === 0) return <EmptyState icon={Wheat} title="No feed recorded yet" />;
  return <DataTable caption="Feed records" columns={columns} rows={rows} rowKey={(r) => r.id} />;
}
