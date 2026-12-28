import cors from "cors";
import express, { Application, Request, Response } from "express";
import helmet from "helmet";
import morgan from "morgan";
import { getAuth } from "./config/better-auth";

// Lazy-load BetterAuth's Node handler. better-auth/node is ESM; a static import
// becomes require() in our CJS build and crashes on Vercel (ERR_REQUIRE_ESM).
type NodeHandler = (req: Request, res: Response) => unknown | Promise<unknown>;
let betterAuthNodeHandlerPromise: Promise<NodeHandler> | null = null;
const getBetterAuthNodeHandler = (): Promise<NodeHandler> => {
  if (!betterAuthNodeHandlerPromise) {
    betterAuthNodeHandlerPromise = (async () => {
      // Use dynamic import preserved at runtime (not downleveled to require).
      const mod = (await import(/* webpackIgnore: true */ "better-auth/node")) as any;
      const toNodeHandler = mod.toNodeHandler as (auth: unknown) => NodeHandler;
      return toNodeHandler(getAuth());
    })();
  }
  return betterAuthNodeHandlerPromise;
};
import { env } from "./config/env";
import { errorHandler, notFoundHandler } from "./middlewares/error.middleware";
import { rateLimit } from "./middlewares/rateLimit.middleware";
import { requestTimeout } from "./middlewares/requestTimeout.middleware";
import aiRoutes from "./modules/ai/ai.routes";
import analyticsRoutes from "./modules/analytics/analytics.routes";
import authRoutes from "./modules/auth/auth.routes";
import categoryRoutes from "./modules/categories/category.routes";
import docsRoutes from "./modules/docs/docs.routes";
import healthRoutes from "./modules/health/health.routes";
import listingRoutes from "./modules/listings/listing.routes";
import messagingRoutes from "./modules/messaging/messaging.routes";
import notificationRoutes from "./modules/notifications/notification.routes";
import orderRoutes from "./modules/orders/order.routes";
import paymentRoutes from "./modules/payments/payment.routes";
import reviewRoutes from "./modules/reviews/review.routes";
import sellerAppRoutes from "./modules/sellerApplications/sellerApp.routes";
import userRoutes from "./modules/users/user.routes";
import adminRoutes from "./modules/admin/admin.routes"; // Added admin routes

const CUSTOM_AUTH_ROUTES = new Set([
  "/api/v1/auth/register",
  "/api/v1/auth/login",
  "/api/v1/auth/me",
]);

export const createApp = (): Application => {
  const app = express();
  app.disable("x-powered-by");

  const allowedOrigins = [env.CLIENT_URL, "http://localhost:3000", "http://127.0.0.1:3000"]
    .filter(Boolean)
    .filter((value, index, arr) => arr.indexOf(value) === index);

  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow non-browser clients (no Origin header) and configured web origins.
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "stripe-signature"],
    })
  );

  // Prevent hung requests from leaving clients stuck on "Submitting...".
  app.use(requestTimeout(25_000));
  app.use(helmet());
  app.use(morgan(env.NODE_ENV === "production" ? "combined" : "dev"));

  // BetterAuth needs the raw request stream, so mount before JSON body parsers.
  // Custom /register, /login and /me endpoints use our standardized JSON envelope.
  app.use((req: Request, res: Response, next) => {
    if (
      !req.path.startsWith("/api/v1/auth/") ||
      CUSTOM_AUTH_ROUTES.has(req.path)
    ) {
      return next();
    }
    return getBetterAuthNodeHandler()
      .then((handler) => handler(req, res))
      .catch(next);
  });

  // Stripe webhook must receive the raw body for signature verification.
  app.use(
    "/api/v1/payments/stripe/webhook",
    express.raw({ type: "application/json" })
  );

  // Skip JSON parsing for Stripe webhook (raw body already captured above).
  app.use((req: Request, res: Response, next) => {
    if (req.originalUrl === "/api/v1/payments/stripe/webhook") return next();
    return express.json({ limit: "1mb" })(req, res, next);
  });

  app.use(express.urlencoded({ extended: true }));

  // Sensitive endpoints: basic in-memory per-IP throttling.
  const authLimiter = rateLimit(30, 15 * 60 * 1000); // 30 / 15 min
  const aiLimiter = rateLimit(20, 60 * 1000); // 20 / min

  app.use("/health", healthRoutes);
  app.use("/api/v1/health", healthRoutes);

  // Apply auth rate limiting to custom register/login before the auth router.
  app.post("/api/v1/auth/register", authLimiter);
  app.post("/api/v1/auth/login", authLimiter);
  app.use("/api/v1/auth", authRoutes);

  app.use("/api/v1/categories", categoryRoutes);
  app.use("/api/v1/listings", listingRoutes);
  app.use("/api/v1/orders", orderRoutes);
  app.use("/api/v1/payments", paymentRoutes);
  app.use("/api/v1/seller-applications", sellerAppRoutes);
  app.use("/api/v1/reviews", reviewRoutes);
  app.use("/api/v1/ai", aiLimiter, aiRoutes);
  app.use("/api/v1/analytics", analyticsRoutes);
  app.use("/api/v1/users", userRoutes);
  app.use("/api/v1/conversations", messagingRoutes);
  app.use("/api/v1/notifications", notificationRoutes);
  app.use("/api/v1/admin", adminRoutes); // Added admin routes
  app.use("/api/v1", docsRoutes);

  // 404 + global error handlers must be registered last.
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};