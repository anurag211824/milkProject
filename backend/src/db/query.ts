import type { PoolClient, QueryResultRow } from "pg";
import { pool } from "./pool.js";

/** A pool or a transaction client; repositories accept either. */
export type Queryable = Pick<PoolClient, "query">;

export async function query<T extends QueryResultRow>(
  sql: string,
  params: readonly unknown[] = [],
  db: Queryable = pool,
): Promise<T[]> {
  const result = await db.query<T>(sql, [...params]);
  return result.rows;
}

export async function queryOne<T extends QueryResultRow>(
  sql: string,
  params: readonly unknown[] = [],
  db: Queryable = pool,
): Promise<T | undefined> {
  const rows = await query<T>(sql, params, db);
  return rows[0];
}
