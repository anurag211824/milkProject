import { logger } from "../config/logger.js";
import { query } from "./query.js";

export interface CleanupResult {
  refreshTokens: number;
  resetTokens: number;
  idempotencyKeys: number;
}

/**
 * Deletes rows nobody can use any more: refresh tokens expired over 7 days ago, password reset
 * tokens expired over a day ago, and idempotency keys older than 24 hours. Business data is never touched.
 */
export async function cleanUpExpired(): Promise<CleanupResult> {
  const refresh = await query<{ id: number }>("DELETE FROM refresh_tokens WHERE expires_at < now() - interval '7 days' RETURNING id");
  const reset = await query<{ id: number }>("DELETE FROM password_reset_tokens WHERE expires_at < now() - interval '1 day' RETURNING id");
  const keys = await query<{ key: string }>("DELETE FROM idempotency_keys WHERE created_at < now() - interval '24 hours' RETURNING key");
  return { refreshTokens: refresh.length, resetTokens: reset.length, idempotencyKeys: keys.length };
}

const EVERY_SIX_HOURS = 6 * 60 * 60 * 1000;

/** Runs the clean-up now and every six hours. The timer never keeps the process alive on its own. */
export function scheduleCleanup(): NodeJS.Timeout {
  const run = () => {
    cleanUpExpired()
      .then((result) => logger.info(result, "Expired tokens and keys cleaned up"))
      .catch((error: unknown) => logger.warn({ err: error }, "Clean-up failed; it will run again later"));
  };
  run();
  const timer = setInterval(run, EVERY_SIX_HOURS);
  timer.unref();
  return timer;
}
