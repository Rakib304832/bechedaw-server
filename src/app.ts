import cors from "cors";
import express, { Application, Request, Response } from "express";
import helmet from "helmet";
import morgan from "morgan";

export const createApp = (): Application => {
  const app = express();

  const clientUrl = process.env.CLIENT_URL || "http://localhost:3000";

  app.use(
    cors({
      origin: clientUrl,
      credentials: true,
    })
  );
  app.use(helmet());
  app.use(morgan("dev"));
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  app.get("/health", (_req: Request, res: Response) => {
    res.status(200).json({
      success: true,
      message: "Bechedaw API is running",
      data: {
        status: "ok",
        timestamp: new Date().toISOString(),
        environment: process.env.NODE_ENV || "development",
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

  app.use((req: Request, res: Response) => {
    res.status(404).json({
      success: false,
      message: "Route not found",
      error: {
        path: req.originalUrl,
        method: req.method,
      },
    });
  });

  return app;
};
