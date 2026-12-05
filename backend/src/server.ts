import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { scheduleCleanup } from "./db/maintenance.js";
import { closePool } from "./db/pool.js";

const app = createApp();
const server = app.listen(env.PORT, () => {
  logger.info(`Milk Business API listening on http://localhost:${env.PORT}/api/v1`);
});
// Slow or stuck clients cannot hold connections open forever.
server.headersTimeout = 30_000;
server.requestTimeout = 60_000;
server.keepAliveTimeout = 5_000;

const cleanup = scheduleCleanup();

function shutdown(signal: string): void {
  logger.info(`${signal} received, shutting down`);
  clearInterval(cleanup);
  // Finish requests in flight, then close the database pool. Give up after 10 seconds.
  setTimeout(() => process.exit(1), 10_000).unref();
  server.close(() => {
    void closePool().finally(() => process.exit(0));
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
