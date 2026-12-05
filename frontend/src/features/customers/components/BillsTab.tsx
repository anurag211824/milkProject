import type { Bill } from "@milk/shared";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Receipt } from "lucide-react";
import { DataTable, type Column } from "../../../components/ui/DataTable";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Pagination } from "../../../components/ui/Pagination";
import { formatDate } from "../../../lib/format";
import { BillStatusChip } from "../../bills/components/BillStatusChip";
import { customerBillsQuery } from "../api/customers.queries";
import { moneyCell as money, usePageSetter } from "./tabHelpers";

const BILL_COLUMNS: Column<Bill>[] = [
  { key: "number", header: "Bill", primary: true, cell: (b) => <span className="num">{b.bill_number}</span> },
  { key: "period", header: "Period", cell: (b) => `${formatDate(b.start_date)} – ${formatDate(b.end_date)}` },
  { key: "total", header: "Total", align: "end", cell: (b) => money(b.total_charge) },
  { key: "due", header: "Still due", align: "end", cell: (b) => money(b.outstanding) },
  { key: "status", header: "Status", cell: (b) => <BillStatusChip bill={b} /> },
];

export function BillsTab({ id, page }: { id: number; page: number }) {
  const { data } = useSuspenseQuery(customerBillsQuery(id, page));
  const setPage = usePageSetter();
  if (data.rows.length === 0) return <EmptyState icon={Receipt} title="No bills yet">Bills are made from the milk entries at the end of a period.</EmptyState>;
  return (
    <>
      <DataTable caption="Bills" columns={BILL_COLUMNS} rows={data.rows} rowKey={(b) => b.id} />
      <Pagination pagination={data.pagination} onPageChange={setPage} />
    </>
  );
}
