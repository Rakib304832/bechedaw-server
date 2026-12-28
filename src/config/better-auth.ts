import mongoose from "mongoose";
import { z } from "zod";
import { env } from "./env";
import { dynamicImport } from "../utils/dynamicImport";

export type AuthInstance = any;

let authInstance: AuthInstance | null = null;
let authInitPromise: Promise<AuthInstance> | null = null;

export const getAuth = async (): Promise<AuthInstance> => {
  if (authInstance) return authInstance;
  if (authInitPromise) return authInitPromise;

  authInitPromise = (async () => {
    const db = mongoose.connection.db;
    if (!db) {
      throw new Error(
        "MongoDB is not connected. Call connectDB() before initializing auth."
      );
    }

    const [{ betterAuth }, { mongodbAdapter }, { jwt }] = await Promise.all([
      dynamicImport<any>("better-auth"),
      dynamicImport<any>("better-auth/adapters/mongodb"),
      dynamicImport<any>("better-auth/plugins"),
    ]);

    // Mongoose bundles its own mongodb types; cast to avoid duplicate-type mismatch.
    const client = mongoose.connection.getClient() as unknown;

    const baseURL = env.BETTER_AUTH_URL || `http://localhost:${env.PORT}`;
    const trustedOrigins = Array.from(
      new Set([env.CLIENT_URL, baseURL, "http://localhost:3000", "http://127.0.0.1:3000"].filter(Boolean))
    );

    authInstance = betterAuth({
      appName: "Bechedaw",
      baseURL,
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
      // Google social login. New users get the default non-admin role (user/none);
      // existing users keep their current role because role is only set on create.
      socialProviders:
        env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
          ? {
              google: {
                clientId: env.GOOGLE_CLIENT_ID,
                clientSecret: env.GOOGLE_CLIENT_SECRET,
              },
            }
          : undefined,
      // Allow linking a Google account to an existing user with the same verified email.
      account: {
        accountLinking: {
          enabled: true,
          trustedProviders: ["google"],
        },
      },
      trustedOrigins,
      // Cookie settings for cross-origin client (credentials included via CORS).
      advanced: {
        useSecureCookies: env.NODE_ENV === "production",
        defaultCookieAttributes: {
          sameSite: env.NODE_ENV === "production" ? "none" : "lax",
          secure: env.NODE_ENV === "production",
          httpOnly: true,
        },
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
            before: async (user: any) => {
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
            after: async (user: any) => {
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
            before: async (session: any) => {
              const { User } = await import("../modules/users/user.model");
              const user = await User.findById(session.userId).lean();
              if (!user || (user as any).isBanned) return false;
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
            definePayload: ({ user }: any) => ({
              role: (user as Record<string, unknown>).role,
              sellerStatus: (user as Record<string, unknown>).sellerStatus,
              isBanned: (user as Record<string, unknown>).isBanned,
            }),
          },
        }),
      ],
    }) as unknown as AuthInstance;

    return authInstance;
  })().catch((err) => {
    authInitPromise = null;
    throw err;
  });

  return authInitPromise;
};
