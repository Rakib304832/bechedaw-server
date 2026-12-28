import "dotenv/config";
import { createApp } from "./app";
import { getAuth } from "./config/better-auth";
import { connectDB, disconnectDB } from "./config/db";
import { env } from "./config/env";
import { seedDemoAdmin } from "./config/seed";
import { backfillPendingSellerApplications } from "./modules/sellerApplications/sellerApp.service";
import { migrateLegacyActiveListings } from "./modules/listings/listing.service";

const startServer = async () => {
  try {
    await connectDB();

    // Initialize BetterAuth after DB connection (requires mongoose db/client).
    const auth = await getAuth();
    if (!auth) {
      throw new Error("Failed to initialize BetterAuth");
    }
    console.log("[auth] BetterAuth initialized");

    // Idempotent demo admin: admin@bechedaw.demo / demo123
    await seedDemoAdmin();
    await migrateLegacyActiveListings();
    await backfillPendingSellerApplications();

    const app = createApp();

    const server = app.listen(env.PORT, () => {
      console.log(`Bechedaw API server running on http://localhost:${env.PORT}`);
    });

    const shutdown = async (signal: string) => {
      console.log(`[shutdown] Received ${signal}; closing server...`);
      server.close(async () => {
        try {
          await disconnectDB();
          console.log("[shutdown] Clean exit");
          process.exit(0);
        } catch (err) {
          console.error("[shutdown] Error during DB disconnect", err);
          process.exit(1);
        }
      });
      // Force exit if connections hang
      setTimeout(() => process.exit(1), 10_000).unref();
    };

    process.on("SIGINT", () => void shutdown("SIGINT"));
    process.on("SIGTERM", () => void shutdown("SIGTERM"));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown startup error";
    console.error(`[startup] Server failed to start: ${message}`);
    process.exit(1);
  }
};

void startServer();
