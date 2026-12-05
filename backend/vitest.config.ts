import { defineConfig } from "vitest/config";
import { loadEnvFile } from "./src/config/loadEnv.js";

loadEnvFile();
const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ?? "postgres://milk:milk@localhost:5432/milk_business_test";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    globalSetup: ["./test/globalSetup.ts"],
    setupFiles: ["./test/setup.ts"],
    env: {
      NODE_ENV: "test",
      DATABASE_URL: testDatabaseUrl,
      LOG_LEVEL: "silent",
      WHATSAPP_PROVIDER: "mock",
      WHATSAPP_APP_SECRET: "test-webhook-secret",
      WHATSAPP_MOCK_DELAY_MS: "0",
    },
    fileParallelism: false,
    testTimeout: 20000,
    hookTimeout: 60000,
  },
});
