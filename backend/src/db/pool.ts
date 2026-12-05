import pg from "pg";
import { env } from "../config/env.js";

// DATE stays a plain YYYY-MM-DD string; never converted through JS Date.
pg.types.setTypeParser(pg.types.builtins.DATE, (value) => value);
// BIGINT is only used for counts and identity ids here, which fit safely in a JS number.
pg.types.setTypeParser(pg.types.builtins.INT8, (value) => Number.parseInt(value, 10));
// NUMERIC stays a string (pg default) and is parsed at the repository boundary.

export const pool = new pg.Pool({
  connectionString: env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30_000,
  // Never wait forever for a connection, and stop any single query that runs away.
  connectionTimeoutMillis: 10_000,
  statement_timeout: env.DB_STATEMENT_TIMEOUT_MS,
});

export async function closePool(): Promise<void> {
  await pool.end();
}
