import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";

export interface ResetLinkMessage {
  employeeId: number;
  email: string;
  link: string;
}

/**
 * Delivers password reset links. With PASSWORD_RESET_DELIVERY=log (development, no SMTP)
 * the link is printed to the server log. An object, so tests can observe deliveries.
 */
export const resetLinkDelivery = {
  send(message: ResetLinkMessage): void {
    if (env.PASSWORD_RESET_DELIVERY === "log") {
      logger.info({ employeeId: message.employeeId }, `Password reset link for ${message.email}: ${message.link}`);
    }
  },
};
