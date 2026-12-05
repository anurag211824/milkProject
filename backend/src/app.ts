import { existsSync } from "node:fs";
import { resolve } from "node:path";
import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { errorHandler, notFoundHandler } from "./middlewares/errorHandler.js";
import { apiLimiter } from "./middlewares/rateLimit.js";
import { requestId } from "./middlewares/requestId.js";
import { createApiRouter } from "./routes.js";

// Built SPA, served by Express in production (npm start = one process).
const FRONTEND_DIST = resolve(import.meta.dirname, "../../frontend/dist");

export function createApp(): Express {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(requestId);
  app.use(
    pinoHttp({
      logger,
      genReqId: (_req, res) => {
        const id = res.getHeader("x-request-id");
        return typeof id === "string" ? id : "unknown";
      },
      autoLogging: { ignore: (req) => req.url === "/api/v1/health" },
      customSuccessMessage: (req, res) => `${req.method ?? ""} ${req.url ?? ""} ${res.statusCode}`,
      customErrorMessage: (req, res) => `${req.method ?? ""} ${req.url ?? ""} ${res.statusCode}`,
    }),
  );
  app.use(helmet());
  if (env.CORS_ORIGINS.length > 0) {
    app.use(cors({ origin: env.CORS_ORIGINS, credentials: true }));
  }
  app.use(cookieParser());
  app.use(
    express.json({
      limit: "1mb",
      // Webhook signatures are computed over the exact bytes received.
      verify: (req, _res, buffer) => {
        if (req.url?.startsWith("/api/v1/webhooks/")) req.rawBody = buffer;
      },
    }),
  );

  app.use("/api/v1", apiLimiter, createApiRouter());
  app.use("/api", notFoundHandler);

  if (env.NODE_ENV === "production" && existsSync(FRONTEND_DIST)) {
    app.use(express.static(FRONTEND_DIST, { index: false, maxAge: "1h" }));
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      res.sendFile(resolve(FRONTEND_DIST, "index.html"));
    });
  }

  app.use(errorHandler);
  return app;
}
