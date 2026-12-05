import { env } from "../../config/env.js";
import { metaCloudProvider } from "./metaCloudProvider.js";
import { mockProvider } from "./mockProvider.js";

export type DeliveryStatus = "sent" | "delivered" | "read" | "failed";

export interface OutgoingMessage {
  /** 10-digit Indian mobile number. */
  to: string;
  template: string;
  language: string;
  /** Template body parameters, in order. */
  params: string[];
  /** The same message as plain text, for logs and the mock provider. */
  text: string;
}

export type StatusCallback = (providerMessageId: string, status: DeliveryStatus) => Promise<void>;

export interface WhatsAppProvider {
  readonly name: "mock" | "meta";
  send(message: OutgoingMessage): Promise<{ providerMessageId: string }>;
  /** Called once the send is recorded. The mock simulates delivery here; Meta reports via the webhook. */
  afterSent?(providerMessageId: string, onStatus: StatusCallback): void;
}

/** Safe error for message_logs.error_message: never includes tokens or raw provider payloads. */
export class ProviderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProviderError";
  }
}

export function getProvider(): WhatsAppProvider {
  return env.WHATSAPP_PROVIDER === "meta" ? metaCloudProvider : mockProvider;
}
