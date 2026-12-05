import type { AuthUser } from "@milk/shared";

declare global {
  namespace Express {
    interface Request {
      /** Set by the authenticate middleware on protected routes. */
      user?: AuthUser;
      /** Set by the requestId middleware on every request. */
      requestId: string;
    }
  }
}

declare module "http" {
  interface IncomingMessage {
    /** Raw request bytes, kept only for webhook signature checks. */
    rawBody?: Buffer;
  }
}

export {};
