import { ROLE_LABELS, type PendingSalary } from "@milk/shared";
import { UsersRound, Wallet } from "lucide-react";
import { Link } from "react-router";
import { Button } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { formatMoney } from "../../../lib/format";
import type { PayTarget } from "./PayStaffDialog";
import "./PendingSalaryList.css";

/** One card per person: what they earned from attendance, what was paid, and what is still due. */
export function PendingSalaryList({ pending, canPay, onPay }: { pending: PendingSalary; canPay: boolean; onPay: (target: PayTarget) => void }) {
  if (pending.employees.length === 0) return <EmptyState icon={UsersRound} title="No salaried staff this month" />;
  return (
    <ul className="pending-salary-list">
      {pending.employees.map((row) => (
        <li key={row.employee_id} className="pending-salary-list__card" data-state={row.pending > 0 ? "due" : row.pending < 0 ? "over" : "clear"}>
          <div className="pending-salary-list__who">
            <Link to={`/staff/${row.employee_id}?tab=pay`}><strong>{row.employee_name}</strong></Link>
            <span>{ROLE_LABELS[row.role]} · {formatMoney(row.monthly_salary)} a month</span>
          </div>
          <dl className="pending-salary-list__numbers">
            <div><dt>Days paid</dt><dd className="num">{row.paid_days} <small>of {row.marked_days} marked</small></dd></div>
            <div><dt>Earned</dt><dd className="num">{formatMoney(row.earned)}</dd></div>
            <div><dt>Paid</dt><dd className="num">{formatMoney(row.salary_paid)}</dd></div>
            <div><dt>Advance</dt><dd className="num">{formatMoney(row.advances)}</dd></div>
          </dl>
          <div className="pending-salary-list__due">
            <span>{row.pending < 0 ? "Advance over earnings" : "Still to pay"}</span>
            <strong className="num">{formatMoney(Math.abs(row.pending))}</strong>
            {canPay && (
              <Button
                icon={Wallet}
                variant={row.pending > 0 ? "primary" : "secondary"}
                onClick={() => onPay({ employee_id: row.employee_id, employee_name: row.employee_name, pending: row.pending })}
              >
                Pay
              </Button>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
