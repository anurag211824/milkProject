import { createHash } from "node:crypto";
import type { Request, Response } from "express";
import { z } from "zod";
import { query, queryOne } from "../db/query.js";
import { ApiError } from "./ApiError.js";
import { envelopeOf, type RouteResult } from "./ApiResponse.js";

export const IDEMPOTENCY_HEADER = "Idempotency-Key";
const KEY_PATTERN = /^[A-Za-z0-9_\-:.]{8,100}$/;
/** Status 0 marks a request that is still running (the real status is written when it finishes). */
const IN_PROGRESS = 0;

const storedBody = z.record(z.string(), z.unknown());

function requestHash(req: Request): string {
  const path = req.originalUrl.split("?")[0] ?? "";
  const body: unknown = req.body;
  return createHash("sha256").update(JSON.stringify({ method: req.method, path, body: body ?? null })).digest("hex");
}

/**
 * Safe retries for POST requests. With an `Idempotency-Key` header, the first request runs and its
 * response is kept for 24 hours; a retry with the same key and the same request gets that response
 * again (header `Idempotent-Replayed: true`) instead of creating a second payment, bill or entry.
 * The same key with a different request is refused (422); a retry while the first is still running gets 409.
 * Failed requests are not kept, so the client may fix the problem and send the same key again.
 */
export async function runIdempotent(req: Request, res: Response, userId: number, run: () => Promise<RouteResult | void>): Promise<RouteResult | void> {
  const key = req.get(IDEMPOTENCY_HEADER);
  if (key === undefined) return run();
  if (!KEY_PATTERN.test(key)) {
    throw ApiError.badRequest(`${IDEMPOTENCY_HEADER} must be 8 to 100 letters, digits or - _ : .`);
  }
  const scope = `user:${userId}`;
  const hash = requestHash(req);
  await query("DELETE FROM idempotency_keys WHERE scope = $1 AND key = $2 AND created_at < now() - interval '24 hours'", [scope, key]);
  const claimed = await queryOne<{ key: string }>(
    `INSERT INTO idempotency_keys (scope, key, request_hash, response_status, response_body) VALUES ($1, $2, $3, $4, '{}')
     ON CONFLICT (scope, key) DO NOTHING RETURNING key`,
    [scope, key, hash, IN_PROGRESS],
  );
  if (!claimed) {
    const existing = await queryOne<{ request_hash: string; response_status: number; response_body: unknown }>(
      "SELECT request_hash, response_status, response_body FROM idempotency_keys WHERE scope = $1 AND key = $2",
      [scope, key],
    );
    if (!existing) throw ApiError.conflict("Please send the request again.");
    if (existing.request_hash !== hash) {
      throw ApiError.unprocessable(`This ${IDEMPOTENCY_HEADER} was already used for a different request.`);
    }
    if (existing.response_status === IN_PROGRESS) throw ApiError.conflict("The same request is still being saved. Please wait a moment.");
    res.setHeader("Idempotent-Replayed", "true");
    if (existing.response_status === 204) {
      res.status(204).end();
      return;
    }
    const body = storedBody.safeParse(existing.response_body);
    res.status(existing.response_status).json(body.success ? body.data : {});
    return;
  }
  try {
    const result = await run();
    if (!result) {
      await query("DELETE FROM idempotency_keys WHERE scope = $1 AND key = $2", [scope, key]);
      return;
    }
    const envelope = envelopeOf(result);
    await query("UPDATE idempotency_keys SET response_status = $3, response_body = $4 WHERE scope = $1 AND key = $2", [
      scope, key, envelope.status, JSON.stringify(envelope.body ?? {}),
    ]);
    return result;
  } catch (error) {
    await query("DELETE FROM idempotency_keys WHERE scope = $1 AND key = $2", [scope, key]);
    throw error;
  }
}
