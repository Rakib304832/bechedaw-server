import cors from "cors";
import express, { Application, Request, Response } from "express";
import helmet from "helmet";
import morgan from "morgan";
import { env } from "./config/env";
import { errorHandler, notFoundHandler } from "./middlewares/error.middleware";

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
  app.use(express.json({ limit: "1mb" }));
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

  // API routes will be mounted here (e.g. /api/v1/...)

  // 404 + global error handlers must be registered last.
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};
