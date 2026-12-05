import pg from "pg";

/** Creates the database named in the URL if it does not exist, by connecting to the "postgres" maintenance DB. */
export async function ensureDatabase(databaseUrl: string): Promise<{ name: string; created: boolean }> {
  const url = new URL(databaseUrl);
  const name = decodeURIComponent(url.pathname.replace(/^\//, ""));
  if (!/^[A-Za-z_][A-Za-z0-9_]{0,62}$/.test(name)) {
    throw new Error(`Database name "${name}" must contain only letters, digits and underscores.`);
  }
  url.pathname = "/postgres";
  const client = new pg.Client({ connectionString: url.toString() });
  await client.connect();
  try {
    const existing = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [name]);
    if (existing.rowCount !== null && existing.rowCount > 0) return { name, created: false };
    // Identifier validated above; CREATE DATABASE cannot take bind parameters.
    await client.query(`CREATE DATABASE "${name}"`);
    return { name, created: true };
  } finally {
    await client.end();
  }
}

/** Drops and recreates the public schema (all tables, views, extensions in it). */
export async function wipeSchema(db: Pick<pg.Client, "query">): Promise<void> {
  await db.query("DROP SCHEMA IF EXISTS public CASCADE");
  await db.query("CREATE SCHEMA public");
}
