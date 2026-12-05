import { z } from "zod";

/** ?page= from the URL: a whole number from 1, otherwise 1. */
export function pageParam(searchParams: URLSearchParams): number {
  return z.coerce.number().int().min(1).catch(1).parse(searchParams.get("page") ?? 1);
}

/** The same URL on another page (a new history entry, so Back returns to the previous page). */
export function withPage(searchParams: URLSearchParams, page: number): URLSearchParams {
  const next = new URLSearchParams(searchParams);
  if (page > 1) next.set("page", String(page));
  else next.delete("page");
  return next;
}
