import type { LedgerRow } from "@milk/shared";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Receipt } from "lucide-react";
import { DataTable, type Column } from "../../../components/ui/DataTable";
import { EmptyState } from "../../../components/ui/EmptyState";
import { formatDate, formatLitres, formatMoney } from "../../../lib/format";
import { customerLedgerQuery } from "../api/customers.queries";
import { moneyCell as money } from "./tabHelpers";
import "./CustomerTabs.css";

const LEDGER_COLUMNS: Column<LedgerRow & { key: number }>[] = [
  { key: "date", header: "Date", primary: true, cell: (r) => formatDate(r.date) },
  { key: "what", header: "What", cell: (r) => (r.reference ? `${r.description} · ${r.reference}` : r.description) },
  { key: "debit", header: "Charged", align: "end", cell: (r) => (r.debit ? money(r.debit) : "") },
  { key: "credit", header: "Paid", align: "end", cell: (r) => (r.credit ? money(r.credit) : "") },
  { key: "balance", header: "Balance", align: "end", cell: (r) => <strong>{money(r.balance)}</strong> },
];

export function LedgerTab({ id }: { id: number }) {
  const { data } = useSuspenseQuery(customerLedgerQuery(id));
  return (
    <div className="customer-tabs__ledger">
      <p className="customer-tabs__balance">
        Balance now <strong className="num">{formatMoney(data.closing_balance)}</strong>
        {data.unbilled.entries > 0 && (
          <span> · plus {formatMoney(data.unbilled.amount)} of milk not billed yet ({formatLitres(data.unbilled.litres)})</span>
        )}
      </p>
      {data.rows.length === 0 ? (
        <EmptyState icon={Receipt} title="Nothing in the ledger yet">Bills and payments will appear here.</EmptyState>
      ) : (
        <DataTable caption="Ledger" columns={LEDGER_COLUMNS} rows={data.rows.map((row, key) => ({ ...row, key }))} rowKey={(r) => r.key} />
      )}
      <p className="customer-tabs__basis">{data.basis}</p>
    </div>
  );
}
