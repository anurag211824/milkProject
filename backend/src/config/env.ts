import { z } from "zod";
import { loadEnvFile } from "./loadEnv.js";

loadEnvFile();

function isValidTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-IN", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

const csv = z
  .string()
  .default("")
  .transform((value) => value.split(",").map((item) => item.trim()).filter((item) => item.length > 0));

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  DATABASE_URL: z.url({ message: "DATABASE_URL must be a postgres:// connection URL" }),
  TEST_DATABASE_URL: z.url().optional(),
  /** Longest a single SQL statement may run (migrations are exempt). */
  DB_STATEMENT_TIMEOUT_MS: z.coerce.number().int().min(1000).max(600_000).default(30_000),
  /** Requests per minute per IP across the whole API (sign-in has its own stricter limits). */
  API_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(10).max(100_000).default(600),
  JWT_ACCESS_SECRET: z.string().min(32, "JWT_ACCESS_SECRET must be at least 32 characters (run npm run setup)"),
  TOKEN_HASH_SECRET: z.string().min(32, "TOKEN_HASH_SECRET must be at least 32 characters (run npm run setup)"),
  ACCESS_TOKEN_TTL_MINUTES: z.coerce.number().int().min(1).max(1440).default(15),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  BUSINESS_TZ: z
    .string()
    .default("Asia/Kolkata")
    .refine(isValidTimeZone, "Unknown time zone (use an IANA name such as Asia/Kolkata)"),
  BILL_DUE_DAYS: z.coerce.number().int().min(0).max(90).default(7),
  REMINDER_COOLDOWN_HOURS: z.coerce.number().int().min(0).max(720).default(24),
  APP_BASE_URL: z.url().default("http://localhost:5173"),
  CORS_ORIGINS: csv,
  PASSWORD_RESET_DELIVERY: z.enum(["log"]).default("log"),
  WHATSAPP_PROVIDER: z.enum(["mock", "meta"]).default("mock"),
  WHATSAPP_TOKEN: z.string().default(""),
  WHATSAPP_PHONE_NUMBER_ID: z.string().default(""),
  WHATSAPP_VERIFY_TOKEN: z.string().min(8, "WHATSAPP_VERIFY_TOKEN must be at least 8 characters"),
  WHATSAPP_APP_SECRET: z.string().default(""),
  WHATSAPP_API_VERSION: z.string().default("v21.0"),
  WHATSAPP_TEMPLATE_BILL: z.string().default("milk_bill"),
  WHATSAPP_TEMPLATE_REMINDER: z.string().default("milk_bill_reminder"),
  WHATSAPP_TEMPLATE_RECEIPT: z.string().default("milk_payment_receipt"),
  WHATSAPP_TEMPLATE_LANGUAGE: z.string().default("en"),
  /** Mock provider only: how long until a sent message is marked delivered. */
  WHATSAPP_MOCK_DELAY_MS: z.coerce.number().int().min(0).max(60_000).default(1500),
  BUSINESS_NAME: z.string().default("Milk Business"),
  BUSINESS_ADDRESS: z.string().default(""),
  BUSINESS_PHONE: z.string().default(""),
});

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    const details = z.prettifyError(result.error);
    throw new Error(`Invalid environment configuration in backend/.env:\n${details}`);
  }
  const env = result.data;
  if (env.WHATSAPP_PROVIDER === "meta" && (!env.WHATSAPP_TOKEN || !env.WHATSAPP_PHONE_NUMBER_ID || !env.WHATSAPP_APP_SECRET)) {
    throw new Error(
      "Invalid environment configuration in backend/.env:\nWHATSAPP_PROVIDER=meta needs WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_APP_SECRET.",
    );
  }
  return env;
}

export const env = loadEnv();
