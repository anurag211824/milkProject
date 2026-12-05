// One-shot project setup: install, create .env files, build shared, create DB, migrate, seed.
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");

function run(command) {
  console.log(`\n> ${command}`);
  const result = spawnSync(command, { cwd: root, stdio: "inherit", shell: true });
  if (result.status !== 0) {
    console.error(`\nSetup stopped: "${command}" failed.`);
    process.exit(result.status ?? 1);
  }
}

function createEnv(dir) {
  const target = resolve(root, dir, ".env");
  const example = resolve(root, dir, ".env.example");
  if (existsSync(target)) {
    console.log(`${dir}/.env already exists, keeping it.`);
    return;
  }
  const content = readFileSync(example, "utf8").replaceAll("__GENERATE_SECRET__", () =>
    randomBytes(48).toString("base64url"),
  );
  writeFileSync(target, content);
  console.log(`Created ${dir}/.env`);
}

run("npm install");
createEnv("backend");
createEnv("frontend");
run("npm run build -w @milk/shared");
run("npm run db:setup -w @milk/backend");
console.log("\nSetup complete. Start the app with: npm run dev");
