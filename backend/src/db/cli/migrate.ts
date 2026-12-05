import { runMigrations } from "../migrate.js";
import { pool } from "../pool.js";
import { runCli } from "./run.js";

runCli(async () => {
  const client = await pool.connect();
  try {
    const applied = await runMigrations(client);
    console.log(applied.length > 0 ? `Applied migrations: ${applied.join(", ")}` : "Database is up to date.");
  } finally {
    client.release();
  }
});
