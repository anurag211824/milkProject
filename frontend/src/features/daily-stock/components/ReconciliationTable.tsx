import type { Reconciliation } from "@milk/shared";
import { CircleCheck, Scale } from "lucide-react";
import { Chip } from "../../../components/ui/Chip";
import { DataTable, type Column } from "../../../components/ui/DataTable";
import { EmptyState } from "../../../components/ui/EmptyState";
import { formatDate, formatLitres } from "../../../lib/format";
import "./ReconciliationTable.css";

type Row = Reconciliation["rows"][number];

const ISSUE: Record<Row["issues"][number], string> = {
  no_stock_row: "Stock not saved",
  produced_differs: "Milked differs",
  sold_differs: "Given differs",
  negative_remaining: "More out than in",
};

const COLUMNS: Column<Row & { key: string }>[] = [
  { key: "day", header: "Day", primary: true, cell: (r) => `${formatDate(r.date)} · ${r.session === "morning" ? "Morning" : "Evening"}` },
  { key: "milked", header: "Milked (records)", align: "end", cell: (r) => <span className="num">{formatLitres(r.recorded.produced)}</span> },
  { key: "given", header: "Given (register)", align: "end", cell: (r) => <span className="num">{formatLitres(r.recorded.sold)}</span> },
  { key: "wasted", header: "Wasted", align: "end", cell: (r) => (r.stored ? <span className="num">{formatLitres(r.stored.wasted)}</span> : "–") },
  { key: "left", header: "Left over", align: "end", cell: (r) => (r.expected_remaining === null ? "–" : <strong className="num">{formatLitres(r.expected_remaining)}</strong>) },
  {
    key: "check",
    header: "Check",
    cell: (r) =>
      r.issues.length === 0 ? (
        <Chip tone="success" icon={CircleCheck}>Matches</Chip>
      ) : (
        <span className="reconciliation__issues">{r.issues.map((issue) => <Chip key={issue} tone={issue === "no_stock_row" ? "accent" : "danger"}>{ISSUE[issue]}</Chip>)}</span>
      ),
  },
];

/** Last days, session by session: does what was milked match what was given, wasted and left? */
export function ReconciliationTable({ data }: { data: Reconciliation }) {
  if (data.rows.length === 0) return <EmptyState icon={Scale} title="Nothing to check yet">Milking and register entries will appear here.</EmptyState>;
  return <DataTable caption="Stock check" columns={COLUMNS} rows={data.rows.map((row) => ({ ...row, key: `${row.date}-${row.session}` }))} rowKey={(r) => r.key} />;
}
