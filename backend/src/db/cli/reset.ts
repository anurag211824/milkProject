import { env } from "../../config/env.js";
import { ensureDatabase, wipeSchema } from "../createDatabase.js";
import { runMigrations } from "../migrate.js";
import { pool } from "../pool.js";
import { formatLogins, seedDatabase } from "../seed/seed.js";
import { runCli } from "./run.js";

runCli(async () => {
  if (env.NODE_ENV === "production") {
    throw new Error("db:reset refuses to run when NODE_ENV=production.");
  }
  await ensureDatabase(env.DATABASE_URL);
  const client = await pool.connect();
  try {
    await wipeSchema(client);
    const applied = await runMigrations(client);
    console.log(`Rebuilt schema: ${applied.join(", ")}`);
    const result = await seedDatabase(client);
    console.log(formatLogins(result.logins));
  } finally {
    client.release();
  }
});
