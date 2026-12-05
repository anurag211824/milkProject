import type { ExpenseCategory, ExpenseMonthlySummary } from "@milk/shared";
import { formatMoney } from "../../../lib/format";
import { CATEGORY } from "../expenseCategories";
import "./CategoryBreakdown.css";

/** Where the month's money went: one bar per category, tap a bar to see only those expenses. */
export function CategoryBreakdown({ summary, selected, onSelect }: {
  summary: ExpenseMonthlySummary;
  selected: ExpenseCategory | null;
  onSelect: (category: ExpenseCategory | null) => void;
}) {
  if (summary.categories.length === 0) return null;
  const largest = Math.max(...summary.categories.map((c) => c.amount));
  return (
    <ul className="category-breakdown" aria-label="Spending by category">
      {summary.categories.map((row) => {
        const { label, icon: Icon } = CATEGORY[row.category];
        const share = summary.total > 0 ? Math.round((row.amount / summary.total) * 100) : 0;
        const active = selected === row.category;
        return (
          <li key={row.category}>
            <button type="button" aria-pressed={active} onClick={() => onSelect(active ? null : row.category)}>
              <span className="category-breakdown__label">
                <Icon aria-hidden="true" size={16} /> {label} <small>({row.count})</small>
              </span>
              <span className="category-breakdown__bar" aria-hidden="true">
                <span style={{ inlineSize: `${largest > 0 ? (row.amount / largest) * 100 : 0}%` }} />
              </span>
              <span className="category-breakdown__amount num">
                {formatMoney(row.amount)} <small>{share}%</small>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
