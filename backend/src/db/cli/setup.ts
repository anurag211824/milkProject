import { env } from "../../config/env.js";
import { ensureDatabase } from "../createDatabase.js";
import { runMigrations } from "../migrate.js";
import { pool } from "../pool.js";
import { formatLogins, seedDatabase } from "../seed/seed.js";
import { runCli } from "./run.js";

runCli(async () => {
  const { name, created } = await ensureDatabase(env.DATABASE_URL);
  console.log(created ? `Created database "${name}".` : `Database "${name}" exists.`);
  const client = await pool.connect();
  try {
    const applied = await runMigrations(client);
    console.log(applied.length > 0 ? `Applied migrations: ${applied.join(", ")}` : "Migrations up to date.");
    const result = await seedDatabase(client);
    console.log(result.seeded ? "Seed data inserted." : "Seed skipped: data already exists.");
    console.log(formatLogins(result.logins));
  } finally {
    client.release();
  }
});
