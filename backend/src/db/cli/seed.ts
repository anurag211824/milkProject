import { pool } from "../pool.js";
import { formatLogins, seedDatabase } from "../seed/seed.js";
import { runCli } from "./run.js";

runCli(async () => {
  const client = await pool.connect();
  try {
    const result = await seedDatabase(client);
    console.log(result.seeded ? "Seed data inserted." : "Seed skipped: data already exists.");
    console.log(formatLogins(result.logins));
  } finally {
    client.release();
  }
});
