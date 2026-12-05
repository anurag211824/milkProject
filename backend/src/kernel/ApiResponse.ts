import type { FieldError, Pagination } from "@milk/shared";
import type { Response } from "express";

/** What a route handler returns; defineRoute turns it into the standard envelope. */
export type RouteResult =
  | { status?: 200 | 201; message: string; data: unknown; pagination?: Pagination }
  | { status: 204 };

export function ok(message: string, data: unknown): RouteResult {
  return { status: 200, message, data };
}

export function created(message: string, data: unknown): RouteResult {
  return { status: 201, message, data };
}

export function list(message: string, data: unknown[], pagination: Pagination): RouteResult {
  return { status: 200, message, data, pagination };
}

export function noContent(): RouteResult {
  return { status: 204 };
}

/** The HTTP status and JSON body a result is sent as (no body for 204). */
export function envelopeOf(result: RouteResult): { status: number; body: Record<string, unknown> | null } {
  if (result.status === 204) return { status: 204, body: null };
  const body: Record<string, unknown> = { success: true, message: result.message, data: result.data };
  if (result.pagination) body.pagination = result.pagination;
  return { status: result.status ?? 200, body };
}

export function sendResult(res: Response, result: RouteResult): void {
  const { status, body } = envelopeOf(result);
  if (body === null) {
    res.status(status).end();
    return;
  }
  res.status(status).json(body);
}

export function sendError(res: Response, status: number, message: string, errors?: FieldError[]): void {
  const body: Record<string, unknown> = { success: false, message, data: null };
  if (errors && errors.length > 0) body.errors = errors;
  res.status(status).json(body);
}
