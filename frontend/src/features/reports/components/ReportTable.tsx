import type { Report } from "@milk/shared";
import { FileSearch } from "lucide-react";
import { Link } from "react-router";
import { DataTable, type Column } from "../../../components/ui/DataTable";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Pagination } from "../../../components/ui/Pagination";
import { useClientList } from "../../../lib/useClientList";
import { formatCell, NUMERIC_FORMATS } from "../reportFormat";
import "./ReportTable.css";

type Row = Report["rows"][number] & { __index: number };

/** 50 rows a page; the totals above and the downloads always cover the whole report. */
const ROWS_PER_PAGE = 50;

/** Any report's rows, formatted by column, with names linking to their profile. */
export function ReportTable({ report }: { report: Report }) {
  const rows: Row[] = report.rows.map((row, index) => ({ ...row, __index: index }));
  const list = useClientList(rows, () => "", ROWS_PER_PAGE);
  const columns: Column<Row>[] = report.columns.map((column, index) => ({
    key: column.key,
    header: column.label,
    align: NUMERIC_FORMATS.includes(column.format) ? "end" : "start",
    primary: index === 0,
    cell: (row) => {
      const text = formatCell(row[column.key] ?? null, column.format);
      const id = column.link ? row[column.link.id_key] : null;
      if (column.link && typeof id === "number") return <Link to={`/${column.link.to}/${id}`}>{text}</Link>;
      return NUMERIC_FORMATS.includes(column.format) ? <span className="num">{text}</span> : text;
    },
  }));
  if (report.rows.length === 0) return <EmptyState icon={FileSearch} title="Nothing in this period" />;
  return (
    <div className="report-table" id={list.listId}>
      <DataTable caption={report.title} columns={columns} rows={list.pageRows} rowKey={(row) => row.__index} />
      <Pagination pagination={list.pagination} onPageChange={list.setPage} />
    </div>
  );
}
