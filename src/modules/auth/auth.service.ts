import mongoose from "mongoose";
import { AppError } from "../../utils/appError";
import { getAuth } from "../../config/better-auth";
import { env } from "../../config/env";
import { User } from "../users/user.model";
import { dynamicImport } from "../../utils/dynamicImport";

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  intent: "buy" | "sell";
  image?: string;
  businessName?: string;
  businessDescription?: string;
  phone?: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

const extractSetCookie = (response: Response): string | null => {
  const raw = response.headers.get("set-cookie");
  if (!raw) return null;
  // Keep only the cookie name=value pair(s) for forwarding / token requests.
  return raw
    .split(/,(?=[^;]+?=)/)
    .map((part) => part.split(";")[0].trim())
    .join("; ");
};

const issueToken = async (cookie: string | null): Promise<string | null> => {
  if (!cookie) return null;
  const auth = await getAuth();
  const baseURL = env.BETTER_AUTH_URL || `http://localhost:${env.PORT}`;
  const tokenRes = await auth.handler(
    new Request(`${baseURL}/api/v1/auth/token`, {
      method: "GET",
      headers: { cookie },
    })
  );
  if (!tokenRes.ok) return null;
  const data = (await tokenRes.json()) as { token?: string };
  return data.token ?? null;
};

export const registerUser = async (input: RegisterInput) => {
  const auth = await getAuth();

  // `intent` is a BetterAuth additionalField with input: true (used in DB hook).
  const body: Record<string, unknown> = {
    name: input.name,
    email: input.email,
    password: input.password,
    intent: input.intent,
    ...(input.image ? { image: input.image } : {}),
    ...(input.businessName ? { businessName: input.businessName } : {}),
    ...(input.businessDescription
      ? { businessDescription: input.businessDescription }
      : {}),
    ...(input.phone ? { phone: input.phone } : {}),
  };

  const response = await auth.api.signUpEmail({
    body: body as never,
    asResponse: true,
  });

  const payload = await response.json();
  if (!response.ok) {
    const serverFailure = response.status >= 500;
    // BetterAuth can include driver messages in 5xx bodies; retain only a generic client error.
    if (serverFailure) {
      console.error("[auth] Registration backend failure", { status: response.status });
    }
    throw new AppError(
      serverFailure
        ? "Authentication service is temporarily unavailable"
        : payload?.message || "Registration failed",
      serverFailure ? 503 : response.status,
      serverFailure ? undefined : payload
    );
  }

  const cookie = extractSetCookie(response);
  const token = await issueToken(cookie);
  const user = await User.findById(payload.user?.id).lean();

  return { user, token, cookie };
};

export const loginUser = async (input: LoginInput) => {
  const auth = await getAuth();

  const response = await auth.api.signInEmail({
    body: { email: input.email, password: input.password },
    asResponse: true,
  });

  const payload = await response.json();
  if (!response.ok) {
    const serverFailure = response.status >= 500;
    // Avoid returning raw Mongo errors forwarded by BetterAuth during login.
    if (serverFailure) {
      console.error("[auth] Login backend failure", { status: response.status });
    }
    throw new AppError(
      serverFailure
        ? "Authentication service is temporarily unavailable"
        : payload?.message || "Invalid email or password",
      serverFailure ? 503 : response.status === 401 ? 401 : 400,
      serverFailure ? undefined : payload
    );
  }

  const cookie = extractSetCookie(response);
  const token = await issueToken(cookie);
  const user = await User.findById(payload.user?.id).lean();
  if (user?.isBanned) {
    throw new AppError("Account is banned", 403);
  }

  return { user, token, cookie };
};

const ALG_BY_CURVE: Record<string, string> = {
  Ed25519: "EdDSA",
  "P-256": "ES256",
  "P-521": "ES512",
};

/**
 * Verifies a BetterAuth-issued JWT using the JWKS stored by the JWT plugin.
 */
export const verifyBearerToken = async (token: string) => {
  try {
    // jose is ESM-only; load dynamically so our CommonJS build works on Vercel.
    const { decodeProtectedHeader, importJWK, jwtVerify } =
      await dynamicImport<any>("jose");
    const header = decodeProtectedHeader(token);
    if (!header.kid) return null;

    const db = mongoose.connection.db;
    if (!db) return null;

    // BetterAuth's mongodbAdapter with `usePlural: true` pluralizes `jwks` to `jwkss`.
    // Check `jwkss` first, with `jwks` as a fallback for manual/custom setups.
    const keys = await db.collection("jwkss").find().toArray();
    const keyDoc =
      keys.find(
        (doc) =>
          doc.id === header.kid ||
          (doc._id && doc._id.toString() === header.kid)
      ) ??
      (await db.collection("jwks").find().toArray()).find(
        (doc) =>
          doc.id === header.kid ||
          (doc._id && doc._id.toString() === header.kid)
      );
    if (!keyDoc?.publicKey) return null;

    const jwk = JSON.parse(keyDoc.publicKey) as any;
    const alg =
      keyDoc.alg ||
      (jwk.kty === "RSA"
        ? "RS256"
        : jwk.crv
          ? ALG_BY_CURVE[jwk.crv]
          : "EdDSA");

    const publicKey = await importJWK(jwk, alg);
    const { payload } = await jwtVerify(token, publicKey, {
      issuer: "bechedaw-api",
      audience: "bechedaw-client",
      algorithms: [alg],
    });

    return payload;
  } catch {
    // Malformed, tampered or expired tokens are treated as unauthenticated.
    return null;
  }
};
