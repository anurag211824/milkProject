import { env } from "../../config/env.js";
import { ensureDatabase, wipeSchema } from "../createDatabase.js";
import { runMigrations } from "../migrate.js";
import { pool } from "../pool.js";
import { runCli } from "./run.js";

/** Deletes everything and leaves an empty database with no logins, so the app opens on "Set up your farm". */
runCli(async () => {
  if (env.NODE_ENV === "production") {
    throw new Error("db:fresh refuses to run when NODE_ENV=production.");
  }
  await ensureDatabase(env.DATABASE_URL);
  const client = await pool.connect();
  try {
    await wipeSchema(client);
    const applied = await runMigrations(client);
    console.log(`Rebuilt schema: ${applied.join(", ")}`);
    console.log("The database is empty. Open the app to make the owner account.");
  } finally {
    client.release();
  }
});
