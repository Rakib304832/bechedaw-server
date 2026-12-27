import "dotenv/config";
import { z } from "zod";

const DEV_BETTER_AUTH_SECRET = "dev-only-bechedaw-better-auth-secret-change-me";
const DEV_JWT_SECRET = "dev-only-bechedaw-jwt-secret-change-me";

const clean = (v: unknown) => {
  if (typeof v !== "string") return v;
  const t = v.trim();
  // Strip accidental wrapping quotes copied into .env values.
  const m = t.match(/^(["'])(.*)\1$/);
  return m ? m[2].trim() : t;
};

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(5000),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  CLIENT_URL: z.preprocess(clean, z.string().url().default("http://localhost:3000")),
  BETTER_AUTH_URL: z.preprocess((v) => (v === "" ? undefined : clean(v)), z.string().url().optional()),

  DATABASE_URL: z.preprocess(clean, z.string().min(1, "DATABASE_URL is required")),

  BETTER_AUTH_SECRET: z.preprocess(
    (v) => (v === "" ? undefined : clean(v)),
    z.string().min(16, "BETTER_AUTH_SECRET must be at least 16 characters").optional()
  ),
  JWT_SECRET: z.preprocess(
    (v) => (v === "" ? undefined : clean(v)),
    z.string().min(16, "JWT_SECRET must be at least 16 characters").optional()
  ),

  DEMO_ADMIN_EMAIL: z.preprocess(clean, z.string().email().default("admin@bechedaw.demo")),
  DEMO_ADMIN_PASSWORD: z.preprocess(clean, z.string().min(6).default("Demo123")),

  STRIPE_SECRET_KEY: z.preprocess((v) => (v === "" ? undefined : clean(v)), z.string().optional()),
  STRIPE_WEBHOOK_SECRET: z.preprocess((v) => (v === "" ? undefined : clean(v)), z.string().optional()),
  SSLCOMMERZ_MODE: z.preprocess((v) => (v === "" ? undefined : clean(v)), z.enum(["sandbox", "live"]).optional()),
  SSLCOMMERZ_STORE_ID: z.preprocess((v) => (v === "" ? undefined : clean(v)), z.string().optional()),
  SSLCOMMERZ_STORE_PASS: z.preprocess((v) => (v === "" ? undefined : clean(v)), z.string().optional()),

  GEMINI_API_KEY: z.preprocess((v) => (v === "" ? undefined : clean(v)), z.string().optional()),

  // Google OAuth (BetterAuth social provider). Both must be set to enable.
  GOOGLE_CLIENT_ID: z.preprocess((v) => (v === "" ? undefined : clean(v)), z.string().optional()),
  GOOGLE_CLIENT_SECRET: z.preprocess((v) => (v === "" ? undefined : clean(v)), z.string().optional()),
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
};
export type Env = typeof env;
