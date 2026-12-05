import type { ExpenseCategory } from "@milk/shared";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";
import { useState } from "react";
import { useLoaderData, useSearchParams } from "react-router";
import { Button } from "../../../components/ui/Button";
import { PageHeader } from "../../../components/ui/PageHeader";
import { Pagination } from "../../../components/ui/Pagination";
import { StatStrip } from "../../../components/ui/StatStrip";
import { TextInput } from "../../../components/ui/TextInput";
import { useToast } from "../../../components/ui/toastContext";
import { monthLong } from "../../../lib/dates";
import { formatMoney, todayIso } from "../../../lib/format";
import { expenseMonthQuery, expensesQuery } from "../api/expenses.api";
import { AddExpenseDialog } from "../components/AddExpenseDialog";
import { CategoryBreakdown } from "../components/CategoryBreakdown";
import { ExpensesTable } from "../components/ExpensesTable";
import { CATEGORY } from "../expenseCategories";
import { expenseParams, type expensesLoader } from "../routes";
import "./ExpensesPage.css";

export function ExpensesPage() {
  const { canWrite, canSeeCows } = useLoaderData<typeof expensesLoader>();
  const [searchParams, setSearchParams] = useSearchParams();
  const params = expenseParams(searchParams);
  const { data: summary } = useSuspenseQuery(expenseMonthQuery(params.month));
  const { data: list } = useSuspenseQuery(expensesQuery(params.month, params.category, params.page));
  const [adding, setAdding] = useState(false);
  const toast = useToast();

  function set(changes: Record<string, string | null>) {
    const next = new URLSearchParams(searchParams);
    for (const [name, value] of Object.entries(changes)) {
      if (value) next.set(name, value);
      else next.delete(name);
    }
    setSearchParams(next, { replace: true, preventScrollReset: true });
  }

  const busiest = summary.days.reduce((best, day) => (day.amount > best.amount ? day : best), { date: "", amount: 0 });
  return (
    <div className="expenses-page">
      <PageHeader
        title="Expenses"
        description="Money spent on the farm. Staff salary is kept in Payroll."
        actions={canWrite && <Button icon={Plus} onClick={() => setAdding(true)}>Add expense</Button>}
      />
      <label className="expenses-page__month">
        <span>Month</span>
        <TextInput type="month" value={params.month} max={todayIso().slice(0, 7)} onChange={(event) => event.target.value && set({ month: event.target.value, page: null })} />
      </label>
      <StatStrip
        label={`Spending in ${monthLong(params.month)}`}
        stats={[
          { label: "Spent this month", value: formatMoney(summary.total), tone: "accent" },
          { label: "Biggest category", value: summary.categories[0] ? CATEGORY[summary.categories[0].category].label : "–" },
          { label: "Biggest day", value: busiest.amount > 0 ? formatMoney(busiest.amount) : "–" },
        ]}
      />
      <section className="expenses-page__section" aria-labelledby="expenses-where">
        <h2 id="expenses-where">Where it went</h2>
        <CategoryBreakdown summary={summary} selected={params.category} onSelect={(category: ExpenseCategory | null) => set({ category, page: null })} />
      </section>
      <section className="expenses-page__section" aria-labelledby="expenses-list">
        <div className="expenses-page__list-head">
          <h2 id="expenses-list">{params.category ? `${CATEGORY[params.category].label} in ${monthLong(params.month)}` : `All of ${monthLong(params.month)}`}</h2>
          {params.category && <Button variant="ghost" icon={X} onClick={() => set({ category: null, page: null })}>Show all</Button>}
        </div>
        <ExpensesTable rows={list.rows} canDelete={canWrite} />
        <Pagination pagination={list.pagination} onPageChange={(page) => set({ page: String(page) })} />
      </section>
      {adding && <AddExpenseDialog canSeeCows={canSeeCows} onDone={(message) => { setAdding(false); if (message) toast.success(message); }} />}
    </div>
  );
}
