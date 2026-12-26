import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { jwt } from "better-auth/plugins";
import mongoose from "mongoose";
import { z } from "zod";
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
    baseURL: env.BETTER_AUTH_URL || `http://localhost:${env.PORT}`,
    basePath: "/api/v1/auth",
    secret: env.BETTER_AUTH_SECRET,
    database: mongodbAdapter(db as any, {
      client: client as any,
      usePlural: true, // users, sessions, accounts, verifications, jwks
      transaction: false, // works on standalone MongoDB and Atlas
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 6,
    },
    user: {
      additionalFields: {
        role: {
          type: "string",
          defaultValue: "user",
          required: false,
          input: false, // never set from public sign-up body
        },
        sellerStatus: {
          type: "string",
          defaultValue: "none",
          required: false,
          input: false,
        },
        businessName: { type: "string", required: false },
        businessDescription: { type: "string", required: false },
        isBanned: {
          type: "boolean",
          defaultValue: false,
          required: false,
          input: false,
        },
        wishlist: {
          type: "string[]",
          defaultValue: [],
          required: false,
          input: false,
        },
        phone: { type: "string", required: false },
        shippingAddress: { type: "string", required: false },
        avatar: { type: "string", required: false },
        // Registration intent ("buy" | "sell"); stripped before DB insert in hook.
        intent: {
          type: "string",
          required: false,
          input: true,
          returned: false,
          validator: { input: z.enum(["buy", "sell"]) },
        },
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const intent = (user as Record<string, unknown>).intent;
            const isSeller = intent === "sell";
            const data: Record<string, unknown> = { ...user };
            delete data.intent;

            return {
              data: {
                ...data,
                role: isSeller ? "seller" : "user",
                sellerStatus: isSeller ? "pending" : "none",
                isBanned: false,
                wishlist: [],
              },
            };
          },
          // Contract: intent=sell creates role=seller, sellerStatus=pending AND
          // a pending SellerApplication with safe defaults when details are omitted.
          after: async (user) => {
            if (
              (user as Record<string, unknown>).role !== "seller" ||
              (user as Record<string, unknown>).sellerStatus !== "pending"
            ) {
              return;
            }
            const { SellerApplication } = await import(
              "../modules/sellerApplications/sellerApp.model"
            );
            const builder = (user as Record<string, unknown>).businessName;
            await SellerApplication.create({
              userId: user.id,
              businessName:
                typeof builder === "string" && builder.trim()
                  ? builder.trim()
                  : user.name,
              businessDescription: "Registered as a seller.",
              nidOrDocument: "Not provided",
              status: "pending",
            });
          },
        },
      },
      session: {
        create: {
          before: async (session) => {
            const { User } = await import("../modules/users/user.model");
            const user = await User.findById(session.userId).lean();
            if (!user || user.isBanned) return false;
          },
        },
      },
    },
    plugins: [
      jwt({
        jwt: {
          issuer: "bechedaw-api",
          audience: "bechedaw-client",
          expirationTime: "1d",
          definePayload: ({ user }) => ({
            role: (user as Record<string, unknown>).role,
            sellerStatus: (user as Record<string, unknown>).sellerStatus,
            isBanned: (user as Record<string, unknown>).isBanned,
          }),
        },
      }),
    ],
    trustedOrigins: [env.CLIENT_URL],
  }) as unknown as AuthInstance;

  return authInstance;
};
