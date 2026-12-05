import type { Pagination } from "@milk/shared";
import { useId, useState } from "react";

export const CLIENT_PAGE_SIZE = 25;

/**
 * Words to look for. "+91 98765-43210" finds 9876543210, and every word must match somewhere,
 * so "amit station" finds Amit on Station Road.
 */
function wordsOf(search: string): string[] {
  return search
    .toLowerCase()
    .split(/\s+/)
    .map((word) => (word === "+91" ? "" : word).replace(/^\+?91(?=\d{10}$)/, "").replace(/^\+/, "").replace(/(\d)-(?=\d)/g, "$1"))
    .filter(Boolean);
}

/** Rows matching the search, in their original order. */
export function filterRows<T>(rows: readonly T[], search: string, textOf: (row: T) => string): readonly T[] {
  const words = wordsOf(search);
  if (words.length === 0) return rows;
  return rows.filter((row) => {
    const text = textOf(row).toLowerCase();
    const digits = text.replace(/[\s-]/g, "");
    return words.every((word) => text.includes(word) || digits.includes(word));
  });
}

/**
 * Search and pages for a list that is already fully loaded (today's register, milking, deliveries).
 * Changing the search goes back to page 1. Put `id={list.listId}` on the list so turning a page
 * scrolls it into view.
 */
export function useClientList<T>(rows: readonly T[], textOf: (row: T) => string, pageSize = CLIENT_PAGE_SIZE) {
  const [search, setSearchValue] = useState("");
  const [page, setPageValue] = useState(1);
  const listId = useId();

  const matches = filterRows(rows, search, textOf);
  const totalPages = Math.max(1, Math.ceil(matches.length / pageSize));
  const current = Math.min(page, totalPages);
  const first = (current - 1) * pageSize;
  const pagination: Pagination = { page: current, limit: pageSize, totalItems: matches.length, totalPages };

  const setSearch = (value: string) => {
    setSearchValue(value);
    setPageValue(1);
  };
  const setPage = (next: number) => {
    setPageValue(next);
    document.getElementById(listId)?.scrollIntoView({ block: "start", behavior: "smooth" });
  };

  return { search, setSearch, pageRows: matches.slice(first, first + pageSize), matchCount: matches.length, pagination, setPage, listId };
}
