import axios from "axios";
import { z } from "zod";
import { env } from "../../config/env.js";
import { ProviderError, type WhatsAppProvider } from "./provider.js";

const sendResponse = z.object({ messages: z.array(z.object({ id: z.string() })).min(1) });
const errorResponse = z.object({ error: z.object({ message: z.string(), code: z.number().optional() }) });

/** WhatsApp Cloud API (Meta): sends an approved template; delivery updates arrive at /webhooks/whatsapp. */
export const metaCloudProvider: WhatsAppProvider = {
  name: "meta",
  async send(message) {
    const url = `https://graph.facebook.com/${env.WHATSAPP_API_VERSION}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`;
    try {
      const response = await axios.post<unknown>(
        url,
        {
          messaging_product: "whatsapp",
          to: `91${message.to}`,
          type: "template",
          template: {
            name: message.template,
            language: { code: message.language },
            components: [{ type: "body", parameters: message.params.map((text) => ({ type: "text", text })) }],
          },
        },
        { headers: { Authorization: `Bearer ${env.WHATSAPP_TOKEN}` }, timeout: 15_000 },
      );
      const parsed = sendResponse.safeParse(response.data);
      const id = parsed.success ? parsed.data.messages[0]?.id : undefined;
      if (!id) throw new ProviderError("WhatsApp did not return a message id");
      return { providerMessageId: id };
    } catch (error) {
      if (error instanceof ProviderError) throw error;
      if (axios.isAxiosError(error)) {
        const body = errorResponse.safeParse(error.response?.data);
        throw new ProviderError(body.success ? `WhatsApp: ${body.data.error.message}` : `WhatsApp could not be reached (${error.code ?? "network"})`);
      }
      throw new ProviderError("WhatsApp send failed");
    }
  },
};
