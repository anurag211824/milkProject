import type { ReactNode } from "react";
import "./DataTable.css";

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  align?: "start" | "end";
  /** Hide the label on phones (for example a name cell that is already the row title). */
  primary?: boolean;
}

export interface DataTableProps<T> {
  caption: string;
  columns: readonly Column<T>[];
  rows: readonly T[];
  rowKey: (row: T) => string | number;
  busy?: boolean;
}

/**
 * Dense table with a sticky header on desktop; on phones each row becomes a stacked
 * card with labels, so nothing needs sideways scrolling.
 */
export function DataTable<T>({ caption, columns, rows, rowKey, busy = false }: DataTableProps<T>) {
  return (
    <div className="ui-data-table" aria-busy={busy || undefined}>
      <table>
        <caption className="visually-hidden">{caption}</caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} scope="col" data-align={column.align ?? "start"}>
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={rowKey(row)} style={{ "--row-index": Math.min(index, 12) }}>
              {columns.map((column) => (
                <td
                  key={column.key}
                  data-label={column.header}
                  data-align={column.align ?? "start"}
                  data-primary={column.primary ? "true" : undefined}
                >
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
