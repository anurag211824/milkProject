import type { EmployeePayment, EmployeePaymentType } from "@milk/shared";
import { Wallet } from "lucide-react";
import { Link } from "react-router";
import { Chip, type ChipTone } from "../../../components/ui/Chip";
import { DataTable, type Column } from "../../../components/ui/DataTable";
import { EmptyState } from "../../../components/ui/EmptyState";
import { monthLong } from "../../../lib/dates";
import { formatDate, formatMoney } from "../../../lib/format";

const MODE = { cash: "Cash", upi: "UPI", bank: "Bank" } as const;
const TYPE: Readonly<Record<EmployeePaymentType, { label: string; tone: ChipTone }>> = {
  salary: { label: "Salary", tone: "success" },
  advance: { label: "Advance", tone: "warning" },
  bonus: { label: "Bonus", tone: "accent" },
};

/** Salary, advances and bonuses paid to staff. */
export function StaffPaymentsTable({ rows, showPerson = true, empty = "Nothing paid yet" }: {
  rows: readonly EmployeePayment[];
  showPerson?: boolean;
  empty?: string;
}) {
  const columns: Column<EmployeePayment>[] = [
    { key: "date", header: "Paid on", primary: !showPerson, cell: (p) => formatDate(p.paid_on) },
    ...(showPerson
      ? [{ key: "who", header: "Person", primary: true, cell: (p: EmployeePayment) => <Link to={`/staff/${p.employee_id}?tab=pay`}>{p.employee_name}</Link> }]
      : []),
    { key: "type", header: "Type", cell: (p) => <Chip tone={TYPE[p.type].tone}>{TYPE[p.type].label}</Chip> },
    { key: "for", header: "For month", cell: (p) => monthLong(p.for_month) },
    { key: "amount", header: "Amount", align: "end", cell: (p) => <strong className="num">{formatMoney(p.amount)}</strong> },
    { key: "mode", header: "Paid by", cell: (p) => MODE[p.mode] },
    { key: "note", header: "Note", cell: (p) => p.note ?? "–" },
  ];
  if (rows.length === 0) return <EmptyState icon={Wallet} title={empty} />;
  return <DataTable caption="Staff payments" columns={columns} rows={rows} rowKey={(p) => p.id} />;
}
