import "dotenv/config";
import { z } from "zod";

const DEV_BETTER_AUTH_SECRET = "dev-only-bechedaw-better-auth-secret-change-me";
const DEV_JWT_SECRET = "dev-only-bechedaw-jwt-secret-change-me";

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(5000),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  CLIENT_URL: z.string().url().default("http://localhost:3000"),
  BETTER_AUTH_URL: z.string().url().optional(),

  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),

  BETTER_AUTH_SECRET: z
    .string()
    .min(16, "BETTER_AUTH_SECRET must be at least 16 characters")
    .optional(),
  JWT_SECRET: z
    .string()
    .min(16, "JWT_SECRET must be at least 16 characters")
    .optional(),

  DEMO_ADMIN_EMAIL: z.string().email().default("admin@bechedaw.demo"),
  DEMO_ADMIN_PASSWORD: z.string().min(6).default("Demo123"),

  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  SSLCOMMERZ_MODE: z.enum(["sandbox", "live"]).optional(),
  SSLCOMMERZ_STORE_ID: z.string().trim().optional(),
  SSLCOMMERZ_STORE_PASS: z.string().trim().optional(),

  GEMINI_API_KEY: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues
    .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
    .join("; ");
  console.error(`[env] Invalid environment configuration: ${issues}`);
  throw new Error(`Invalid environment configuration: ${issues}`);
}

const isProduction = parsed.data.NODE_ENV === "production";
const betterAuthSecret =
  parsed.data.BETTER_AUTH_SECRET ??
  (isProduction ? undefined : DEV_BETTER_AUTH_SECRET);
const jwtSecret =
  parsed.data.JWT_SECRET ?? (isProduction ? undefined : DEV_JWT_SECRET);

if (!betterAuthSecret || !jwtSecret) {
  throw new Error(
    "BETTER_AUTH_SECRET and JWT_SECRET are required in production"
  );
}

if (!parsed.data.BETTER_AUTH_SECRET || !parsed.data.JWT_SECRET) {
  console.warn(
    "[env] Using development-only auth secrets. Set BETTER_AUTH_SECRET and JWT_SECRET in .env for production."
  );
}

export const env = {
  ...parsed.data,
  BETTER_AUTH_SECRET: betterAuthSecret,
  JWT_SECRET: jwtSecret,
  // Gateway host is chosen explicitly so NODE_ENV alone cannot couple sandbox
  // credentials to the live endpoint (or live credentials to the sandbox).
  SSLCOMMERZ_MODE:
    parsed.data.SSLCOMMERZ_MODE ?? (isProduction ? "live" : "sandbox"),
};
export type Env = typeof env;
