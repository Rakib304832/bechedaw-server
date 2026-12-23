import cors from "cors";
import express, { Application, Request, Response } from "express";
import helmet from "helmet";
import morgan from "morgan";
import { toNodeHandler } from "better-auth/node";
import { getAuth } from "./config/better-auth";
import { env } from "./config/env";
import { errorHandler, notFoundHandler } from "./middlewares/error.middleware";
import aiRoutes from "./modules/ai/ai.routes";
import analyticsRoutes from "./modules/analytics/analytics.routes";
import authRoutes from "./modules/auth/auth.routes";
import categoryRoutes from "./modules/categories/category.routes";
import listingRoutes from "./modules/listings/listing.routes";
import orderRoutes from "./modules/orders/order.routes";
import paymentRoutes from "./modules/payments/payment.routes";
import reviewRoutes from "./modules/reviews/review.routes";
import sellerAppRoutes from "./modules/sellerApplications/sellerApp.routes";
import userRoutes from "./modules/users/user.routes";

const CUSTOM_AUTH_ROUTES = new Set([
  "/api/v1/auth/register",
  "/api/v1/auth/login",
  "/api/v1/auth/me",
]);

export const createApp = (): Application => {
  const app = express();

  app.use(
    cors({
      origin: env.CLIENT_URL,
      credentials: true,
    })
  );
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
    return toNodeHandler(getAuth())(req, res);
  });

  // Stripe webhook must receive the raw body for signature verification.
  app.use("/api/v1/payments/stripe/webhook", express.raw({ type: "application/json" }));

  // Skip JSON parsing for Stripe webhook (raw body already captured above).
  app.use((req: Request, res: Response, next) => {
    if (req.originalUrl === "/api/v1/payments/stripe/webhook") return next();
    return express.json({ limit: "1mb" })(req, res, next);
  });
  app.use(express.urlencoded({ extended: true }));

  app.get("/health", (_req: Request, res: Response) => {
    res.status(200).json({
      success: true,
      message: "Bechedaw API is running",
      data: {
        status: "ok",
        timestamp: new Date().toISOString(),
        environment: env.NODE_ENV,
      },
    });
  });

  app.get("/", (_req: Request, res: Response) => {
    res.status(200).json({
      success: true,
      message: "Welcome to Bechedaw API",
      data: {
        version: "v1",
        health: "/health",
      },
    });
  });

  app.use("/api/v1/auth", authRoutes);
  app.use("/api/v1/categories", categoryRoutes);
  app.use("/api/v1/listings", listingRoutes);
  app.use("/api/v1/orders", orderRoutes);
  app.use("/api/v1/payments", paymentRoutes);
  app.use("/api/v1/seller-applications", sellerAppRoutes);
  app.use("/api/v1/reviews", reviewRoutes);
  app.use("/api/v1/ai", aiRoutes);
  app.use("/api/v1/analytics", analyticsRoutes);
  app.use("/api/v1/users", userRoutes);

  // 404 + global error handlers must be registered last.
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};
