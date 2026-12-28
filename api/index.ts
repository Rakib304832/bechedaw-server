import type { VercelRequest, VercelResponse } from "@vercel/node";
import "../src/utils/esmTrace";
import { createApp } from "../src/app";
import { getAuth } from "../src/config/better-auth";
import { connectDB } from "../src/config/db";
import { seedDemoAdmin } from "../src/config/seed";
import { migrateLegacyActiveListings } from "../src/modules/listings/listing.service";
import { backfillPendingSellerApplications } from "../src/modules/sellerApplications/sellerApp.service";

let appPromise: Promise<ReturnType<typeof createApp>> | null = null;
let initPromise: Promise<void> | null = null;

async function ensureInitialized() {
  if (!initPromise) {
    initPromise = (async () => {
      await connectDB();
      await getAuth(); // initialize BetterAuth after DB connection
      // Run lightweight startup tasks; do not block requests on non-critical failures.
      try {
        await seedDemoAdmin();
        await migrateLegacyActiveListings();
        await backfillPendingSellerApplications();
      } catch (err) {
        console.error("[vercel:init] startup task warning", err);
      }
    })().catch((err) => {
      initPromise = null; // allow retry on next request
      throw err;
    });
  }
  return initPromise;
}

async function getApp() {
  if (!appPromise) {
    appPromise = (async () => {
      await ensureInitialized();
      return createApp();
    })().catch((err) => {
      appPromise = null;
      throw err;
    });
  }
  return appPromise;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  let app: ReturnType<typeof createApp>;
  try {
    app = await getApp();
  } catch (error) {
    // Initialization runs before Express exists, so sanitize and log DB failures here.
    console.error("[vercel:init] API initialization failed", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
  return app(req as any, res as any);
}
