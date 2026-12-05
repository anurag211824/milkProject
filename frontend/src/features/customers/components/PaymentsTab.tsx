import type { Payment } from "@milk/shared";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Wallet } from "lucide-react";
import { Chip } from "../../../components/ui/Chip";
import { DataTable, type Column } from "../../../components/ui/DataTable";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Pagination } from "../../../components/ui/Pagination";
import { formatDate } from "../../../lib/format";
import { customerPaymentsQuery } from "../api/customers.queries";
import { moneyCell as money, usePageSetter } from "./tabHelpers";

const MODE = { cash: "Cash", upi: "UPI", bank: "Bank" } as const;
const PAYMENT_COLUMNS: Column<Payment>[] = [
  { key: "date", header: "Date", primary: true, cell: (p) => formatDate(p.paid_on) },
  { key: "amount", header: "Amount", align: "end", cell: (p) => money(p.amount) },
  { key: "mode", header: "Paid by", cell: (p) => MODE[p.mode] },
  { key: "bill", header: "For", cell: (p) => p.bill_number ?? "Advance" },
  { key: "state", header: "", cell: (p) => (p.is_reversed ? <Chip tone="danger">Reversed</Chip> : "") },
];

export function PaymentsTab({ id, page }: { id: number; page: number }) {
  const { data } = useSuspenseQuery(customerPaymentsQuery(id, page));
  const setPage = usePageSetter();
  if (data.rows.length === 0) return <EmptyState icon={Wallet} title="No payments yet" />;
  return (
    <>
      <DataTable caption="Payments" columns={PAYMENT_COLUMNS} rows={data.rows} rowKey={(p) => p.id} />
      <Pagination pagination={data.pagination} onPageChange={setPage} />
    </>
  );
}
