import pg from "pg";
import { loadEnvFile } from "../src/config/loadEnv.js";
import { ensureDatabase, wipeSchema } from "../src/db/createDatabase.js";
import { runMigrations } from "../src/db/migrate.js";
import { seedDatabase } from "../src/db/seed/seed.js";

/** Creates the test database if missing, rebuilds the schema from migrations and loads the base seed. */
export default async function setup(): Promise<void> {
  loadEnvFile();
  const url = process.env.TEST_DATABASE_URL ?? "postgres://milk:milk@localhost:5432/milk_business_test";
  if (url === process.env.DATABASE_URL) {
    throw new Error("TEST_DATABASE_URL must differ from DATABASE_URL: tests wipe the test database.");
  }
  await ensureDatabase(url);
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await wipeSchema(client);
    await runMigrations(client);
    await seedDatabase(client);
  } finally {
    await client.end();
  }
}
