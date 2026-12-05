import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { applyStatus } from "./messages.service.js";

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** Meta's subscription check: echo the challenge only when the verify token matches. */
export function verifySubscription(mode: string | undefined, token: string | undefined): boolean {
  return mode === "subscribe" && token !== undefined && safeEqual(token, env.WHATSAPP_VERIFY_TOKEN);
}

/** X-Hub-Signature-256 = "sha256=" + HMAC-SHA256(app secret, raw body). */
export function validSignature(rawBody: Buffer | undefined, header: string | undefined): boolean {
  if (!env.WHATSAPP_APP_SECRET || !rawBody || !header) return false;
  const expected = `sha256=${createHmac("sha256", env.WHATSAPP_APP_SECRET).update(rawBody).digest("hex")}`;
  return safeEqual(header, expected);
}

const statusPayload = z.object({
  entry: z.array(
    z.object({
      changes: z.array(
        z.object({
          value: z.object({
            statuses: z
              .array(
                z.object({
                  id: z.string(),
                  status: z.enum(["sent", "delivered", "read", "failed"]),
                  errors: z.array(z.object({ title: z.string().optional(), message: z.string().optional() })).optional(),
                }),
              )
              .optional(),
          }).loose(),
        }).loose(),
      ),
    }).loose(),
  ),
}).loose();

/**
 * Applies every status in a webhook payload. Unknown ids, replays and out-of-order updates are
 * ignored (status only moves forward), so the same delivery can arrive twice harmlessly.
 */
export async function handleStatusPayload(body: unknown): Promise<{ received: number; changed: number }> {
  const parsed = statusPayload.safeParse(body);
  if (!parsed.success) return { received: 0, changed: 0 };
  let received = 0;
  let changed = 0;
  for (const entry of parsed.data.entry) {
    for (const change of entry.changes) {
      for (const status of change.value.statuses ?? []) {
        received += 1;
        const reason = status.errors?.[0]?.title ?? status.errors?.[0]?.message ?? null;
        if (await applyStatus(status.id, status.status, status.status === "failed" ? `WhatsApp: ${reason ?? "not delivered"}` : null)) changed += 1;
      }
    }
  }
  logger.info({ received, changed }, "WhatsApp webhook processed");
  return { received, changed };
}
