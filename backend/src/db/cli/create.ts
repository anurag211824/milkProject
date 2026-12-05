import { env } from "../../config/env.js";
import { ensureDatabase } from "../createDatabase.js";
import { runCli } from "./run.js";

runCli(async () => {
  const { name, created } = await ensureDatabase(env.DATABASE_URL);
  console.log(created ? `Created database "${name}".` : `Database "${name}" already exists.`);
});
