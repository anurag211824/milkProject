import type { Pagination as PaginationData } from "@milk/shared";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { formatNumber } from "../../lib/format";
import { Button } from "./Button";
import "./Pagination.css";

/** "Page 2 of 5 · 86 total" with big Previous / Next buttons. Hidden when everything fits on one page. */
export function Pagination({ pagination, onPageChange }: { pagination: PaginationData; onPageChange: (page: number) => void }) {
  const { page, totalPages, totalItems } = pagination;
  if (totalItems === 0 || (totalPages <= 1 && page <= 1)) return null;
  return (
    <nav className="ui-pagination" aria-label="Pages">
      <Button variant="secondary" icon={ChevronLeft} disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
        Previous
      </Button>
      <p className="num">
        Page {page} of {totalPages} · {formatNumber(totalItems)} total
      </p>
      <Button variant="secondary" iconEnd={ChevronRight} disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>
        Next
      </Button>
    </nav>
  );
}
