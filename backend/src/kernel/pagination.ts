import type { Pagination } from "@milk/shared";

export interface PageRequest {
  page: number;
  limit: number;
}

export function pageOffset({ page, limit }: PageRequest): number {
  return (page - 1) * limit;
}

export function buildPagination({ page, limit }: PageRequest, totalItems: number): Pagination {
  return { page, limit, totalItems, totalPages: Math.max(1, Math.ceil(totalItems / limit)) };
}

/**
 * Maps a client sortBy value to a SQL ORDER BY fragment through a whitelist.
 * The client value is never interpolated; only whitelisted column expressions are.
 */
export function orderBy<K extends string>(
  whitelist: Readonly<Record<K, string>>,
  sortBy: K,
  order: "asc" | "desc",
  tieBreaker: string,
): string {
  const column = whitelist[sortBy];
  const direction = order === "desc" ? "DESC" : "ASC";
  return `ORDER BY ${column} ${direction} NULLS LAST, ${tieBreaker}`;
}

/** Builds a WHERE clause from optional conditions, keeping parameter numbering consistent. */
export class SqlFilter {
  private readonly conditions: string[] = [];
  readonly params: unknown[] = [];

  /** Adds a condition; every "?" in it becomes the same $n bound to value. */
  add(condition: string, value: unknown): this {
    this.params.push(value);
    this.conditions.push(condition.replaceAll("?", `$${this.params.length}`));
    return this;
  }

  /** Adds a condition that takes no parameter. */
  raw(condition: string): this {
    this.conditions.push(condition);
    return this;
  }

  /** Reserves the next parameter number for a value used outside the WHERE clause. */
  param(value: unknown): string {
    this.params.push(value);
    return `$${this.params.length}`;
  }

  where(): string {
    return this.conditions.length > 0 ? `WHERE ${this.conditions.join(" AND ")}` : "";
  }
}
