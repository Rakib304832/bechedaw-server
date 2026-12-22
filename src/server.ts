import "dotenv/config";
import { createApp } from "./app";
import { getAuth } from "./config/better-auth";
import { connectDB } from "./config/db";
import { env } from "./config/env";
import { seedDemoAdmin } from "./config/seed";

const startServer = async () => {
  try {
    await connectDB();

    // Initialize BetterAuth after DB connection (requires mongoose db/client).
    const auth = getAuth();
    if (!auth) {
      throw new Error("Failed to initialize BetterAuth");
    }
    console.log("[auth] BetterAuth initialized");

    // Idempotent demo admin: admin@bechedaw.demo / demo123
    await seedDemoAdmin();

    const app = createApp();

    app.listen(env.PORT, () => {
      console.log(`Bechedaw API server running on http://localhost:${env.PORT}`);
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown startup error";
    console.error(`[startup] Server failed to start: ${message}`);
    process.exit(1);
  }
};

void startServer();
