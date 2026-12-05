import type { Expense } from "@milk/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ReceiptIndianRupee, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { Button } from "../../../components/ui/Button";
import { ConfirmDialog } from "../../../components/ui/ConfirmDialog";
import { DataTable, type Column } from "../../../components/ui/DataTable";
import { EmptyState } from "../../../components/ui/EmptyState";
import { useToast } from "../../../components/ui/toastContext";
import { toApiError } from "../../../lib/apiError";
import { formatDate, formatMoney } from "../../../lib/format";
import { deleteExpense, expenseKeys } from "../api/expenses.api";
import { CATEGORY } from "../expenseCategories";
import "./ExpensesTable.css";

const MODE = { cash: "Cash", upi: "UPI", bank: "Bank" } as const;

/** Expenses with a Delete button (asks first) for people who can record them. */
export function ExpensesTable({ rows, canDelete }: { rows: readonly Expense[]; canDelete: boolean }) {
  const [deleting, setDeleting] = useState<Expense | null>(null);
  const queryClient = useQueryClient();
  const toast = useToast();
  const remove = useMutation({
    mutationFn: (expense: Expense) => deleteExpense(expense.id),
    onSuccess: async (_result, expense) => {
      await queryClient.invalidateQueries({ queryKey: expenseKeys.all });
      setDeleting(null);
      toast.success(`${CATEGORY[expense.category].label} ${formatMoney(expense.amount)} deleted`);
    },
    onError: (error) => {
      setDeleting(null);
      toast.error(toApiError(error).message);
    },
  });

  const columns: Column<Expense>[] = [
    { key: "date", header: "Date", cell: (x) => formatDate(x.expense_date) },
    {
      key: "what",
      header: "For",
      primary: true,
      cell: (x) => {
        const { label, icon: Icon } = CATEGORY[x.category];
        return (
          <span className="expenses-table__what">
            <Icon aria-hidden="true" size={16} /> {label}
            {x.cow_id !== null && <> · <Link to={`/cows/${x.cow_id}`}>{x.cow_name}</Link></>}
          </span>
        );
      },
    },
    { key: "amount", header: "Amount", align: "end", cell: (x) => <strong className="num">{formatMoney(x.amount)}</strong> },
    { key: "mode", header: "Paid by", cell: (x) => MODE[x.mode] },
    { key: "note", header: "Note", cell: (x) => x.note ?? "–" },
    { key: "by", header: "Entered by", cell: (x) => x.recorded_by_name ?? "–" },
    ...(canDelete
      ? [{
          key: "delete",
          header: "",
          align: "end" as const,
          cell: (x: Expense) => <Button variant="ghost" icon={Trash2} aria-label={`Delete ${CATEGORY[x.category].label} ${formatMoney(x.amount)}`} onClick={() => setDeleting(x)}>Delete</Button>,
        }]
      : []),
  ];

  if (rows.length === 0) return <EmptyState icon={ReceiptIndianRupee} title="No expenses here" />;
  return (
    <>
      <DataTable caption="Expenses" columns={columns} rows={rows} rowKey={(x) => x.id} busy={remove.isPending} />
      <ConfirmDialog
        open={deleting !== null}
        title="Delete this expense?"
        confirmLabel="Delete"
        busy={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting)}
        onCancel={() => setDeleting(null)}
      >
        {deleting && (
          <p>
            {CATEGORY[deleting.category].label}, {formatMoney(deleting.amount)} on {formatDate(deleting.expense_date)}. Only delete it if it was entered by mistake.
          </p>
        )}
      </ConfirmDialog>
    </>
  );
}
