import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Queryable } from "./query.js";

// Resolves to backend/src/db/migrations from both src/db and dist/db.
export const MIGRATIONS_DIR = resolve(import.meta.dirname, "../../src/db/migrations");
const MIGRATION_LOCK_ID = 727_001;

export function listMigrationFiles(): string[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((name) => name.endsWith(".sql"))
    .sort();
}

/** Applies pending .sql migrations in order, each in its own transaction. Returns applied names. */
export async function runMigrations(db: Queryable): Promise<string[]> {
  await db.query(
    "CREATE TABLE IF NOT EXISTS schema_migrations (name varchar(255) PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
  );
  // Building indexes on a large database can take a while; migrations are exempt from the query time limit.
  await db.query("SET statement_timeout = 0");
  await db.query("SELECT pg_advisory_lock($1)", [MIGRATION_LOCK_ID]);
  const applied: string[] = [];
  try {
    const done = await db.query<{ name: string }>("SELECT name FROM schema_migrations");
    const doneNames = new Set(done.rows.map((row) => row.name));
    for (const name of listMigrationFiles()) {
      if (doneNames.has(name)) continue;
      const sql = readFileSync(resolve(MIGRATIONS_DIR, name), "utf8");
      await db.query("BEGIN");
      try {
        await db.query(sql);
        await db.query("INSERT INTO schema_migrations (name) VALUES ($1)", [name]);
        await db.query("COMMIT");
      } catch (error) {
        await db.query("ROLLBACK");
        throw new Error(`Migration ${name} failed: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
      }
      applied.push(name);
    }
  } finally {
    await db.query("SELECT pg_advisory_unlock($1)", [MIGRATION_LOCK_ID]);
  }
  return applied;
}
