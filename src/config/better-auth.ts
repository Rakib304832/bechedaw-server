import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { jwt } from "better-auth/plugins";
import mongoose from "mongoose";
import { env } from "./env";

export type AuthInstance = ReturnType<typeof betterAuth>;

let authInstance: AuthInstance | null = null;

export const getAuth = (): AuthInstance => {
  if (authInstance) return authInstance;

  const db = mongoose.connection.db;
  if (!db) {
    throw new Error(
      "MongoDB is not connected. Call connectDB() before initializing auth."
    );
  }

  // Mongoose bundles its own mongodb types; cast to avoid duplicate-type mismatch.
  const client = mongoose.connection.getClient() as unknown;

  authInstance = betterAuth({
    appName: "Bechedaw",
    baseURL: env.CLIENT_URL,
    secret: env.BETTER_AUTH_SECRET,
    database: mongodbAdapter(db as any, { client: client as any }),
    emailAndPassword: {
      enabled: true,
    },
    plugins: [
      jwt({
        jwt: {
          issuer: "bechedaw-api",
          audience: "bechedaw-client",
        },
      }),
    ],
    trustedOrigins: [env.CLIENT_URL],
  }) as unknown as AuthInstance;

  return authInstance;
};
