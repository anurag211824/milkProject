import type { Entry } from "@milk/shared";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Lock, Milk } from "lucide-react";
import { Chip } from "../../../components/ui/Chip";
import { DataTable, type Column } from "../../../components/ui/DataTable";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Pagination } from "../../../components/ui/Pagination";
import { formatDate, formatLitres } from "../../../lib/format";
import { customerEntriesQuery } from "../api/customers.queries";
import { moneyCell as money, usePageSetter } from "./tabHelpers";

const ENTRY_COLUMNS: Column<Entry>[] = [
  { key: "date", header: "Date", primary: true, cell: (e) => `${formatDate(e.entry_date)} · ${e.session === "morning" ? "Morning" : "Evening"}` },
  { key: "litres", header: "Litres", align: "end", cell: (e) => (e.status === "absent" ? <Chip tone="danger">Absent</Chip> : <span className="num">{formatLitres(e.milk_quantity)}</span>) },
  { key: "amount", header: "Amount", align: "end", cell: (e) => money(e.amount) },
  { key: "bill", header: "Bill", cell: (e) => (e.bill_id ? <Chip icon={Lock}>Billed</Chip> : <Chip tone="accent">Not billed</Chip>) },
];

export function EntriesTab({ id, page }: { id: number; page: number }) {
  const { data } = useSuspenseQuery(customerEntriesQuery(id, page));
  const setPage = usePageSetter();
  if (data.rows.length === 0) return <EmptyState icon={Milk} title="No milk entries yet">Entries appear here once they are saved in the daily register.</EmptyState>;
  return (
    <>
      <DataTable caption="Milk entries" columns={ENTRY_COLUMNS} rows={data.rows} rowKey={(e) => e.id} />
      <Pagination pagination={data.pagination} onPageChange={setPage} />
    </>
  );
}
