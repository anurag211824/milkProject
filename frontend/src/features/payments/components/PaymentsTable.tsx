import type { Payment } from "@milk/shared";
import { Undo2, Wallet } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { Button } from "../../../components/ui/Button";
import { Chip } from "../../../components/ui/Chip";
import { DataTable, type Column } from "../../../components/ui/DataTable";
import { EmptyState } from "../../../components/ui/EmptyState";
import { useToast } from "../../../components/ui/toastContext";
import { formatDate, formatMoney } from "../../../lib/format";
import { ReversePaymentDialog } from "./ReversePaymentDialog";

const MODE = { cash: "Cash", upi: "UPI", bank: "Bank" } as const;

/** Payments with an Undo button for people allowed to reverse. */
export function PaymentsTable({ rows, canReverse, showCustomer = true, empty = "No payments yet" }: {
  rows: readonly Payment[];
  canReverse: boolean;
  showCustomer?: boolean;
  empty?: string;
}) {
  const [reversing, setReversing] = useState<Payment | null>(null);
  const toast = useToast();
  const columns: Column<Payment>[] = [
    { key: "date", header: "Date", primary: !showCustomer, cell: (p) => formatDate(p.paid_on) },
    ...(showCustomer
      ? [{ key: "who", header: "Customer", primary: true, cell: (p: Payment) => <Link to={`/customers/${p.customer_id}`}>{p.customer_name}</Link> }]
      : []),
    { key: "amount", header: "Amount", align: "end", cell: (p) => <strong className="num">{formatMoney(p.amount)}</strong> },
    { key: "mode", header: "Paid by", cell: (p) => MODE[p.mode] },
    { key: "for", header: "For", cell: (p) => (p.bill_id ? <Link to={`/bills/${p.bill_id}`}>{p.bill_number}</Link> : <Chip tone="info">Advance</Chip>) },
    { key: "by", header: "Taken by", cell: (p) => p.received_by_name ?? "–" },
    {
      key: "state",
      header: "",
      align: "end",
      cell: (p) =>
        p.is_reversed ? (
          <Chip tone="danger" icon={Undo2}>Reversed</Chip>
        ) : (
          canReverse && <Button variant="ghost" icon={Undo2} onClick={() => setReversing(p)}>Undo</Button>
        ),
    },
  ];
  if (rows.length === 0) return <EmptyState icon={Wallet} title={empty} />;
  return (
    <>
      <DataTable caption="Payments" columns={columns} rows={rows} rowKey={(p) => p.id} />
      {reversing && (
        <ReversePaymentDialog
          payment={reversing}
          onDone={(message) => {
            setReversing(null);
            if (message) toast.success(message);
          }}
        />
      )}
    </>
  );
}
