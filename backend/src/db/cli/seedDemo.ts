import { pool } from "../pool.js";
import { addDemoData } from "../seed/demo.js";
import { formatLogins, seedDatabase } from "../seed/seed.js";
import { runCli } from "./run.js";

/** Base seed (if the database is empty) plus three months of demo activity, so dashboards and reports have something to show. */
runCli(async () => {
  const client = await pool.connect();
  let logins: Awaited<ReturnType<typeof seedDatabase>>["logins"];
  try {
    const base = await seedDatabase(client);
    logins = base.logins;
    console.log(base.seeded ? "Base seed data inserted." : "Base seed already present.");
  } finally {
    client.release();
  }
  const result = await addDemoData();
  if (result.added) {
    console.log("Demo data added:");
    for (const line of result.summary) console.log(`  - ${line}`);
  } else {
    for (const line of result.summary) console.log(line);
  }
  console.log(formatLogins(logins));
});
