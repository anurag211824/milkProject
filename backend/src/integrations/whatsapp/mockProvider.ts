import { randomUUID } from "node:crypto";
import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import type { WhatsAppProvider } from "./provider.js";

/**
 * Development provider: needs no keys. "Sends" by logging the text, then simulates the
 * delivery receipt through the same status-update path the real webhook uses.
 */
export const mockProvider: WhatsAppProvider = {
  name: "mock",
  send(message) {
    const providerMessageId = `mock-${randomUUID()}`;
    logger.info({ to: message.to, template: message.template }, `WhatsApp (mock) to ${message.to}: ${message.text}`);
    return Promise.resolve({ providerMessageId });
  },
  afterSent(providerMessageId, onStatus) {
    setTimeout(() => {
      onStatus(providerMessageId, "delivered").catch((error: unknown) => {
        logger.warn({ err: error }, "Mock WhatsApp delivery update failed");
      });
    }, env.WHATSAPP_MOCK_DELAY_MS).unref();
  },
};
