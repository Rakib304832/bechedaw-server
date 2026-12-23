import { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { env } from "../config/env";
import { AppError } from "../utils/appError";

export const notFoundHandler = (req: Request, _res: Response, next: NextFunction) => {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404));
};

export const errorHandler = (
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
) => {
  let statusCode = 500;
  let message = "Internal server error";
  let details: unknown;

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    message = err.message;
    details = err.details;
  } else if (err instanceof ZodError) {
    statusCode = 400;
    message = "Validation failed";
    details = err.flatten();
  } else if (err instanceof Error) {
    // Avoid leaking internal error details in production
    message = env.NODE_ENV === "production" ? "Internal server error" : err.message;
  }

  const payload: {
    success: false;
    message: string;
    error?: unknown;
    stack?: string;
  } = {
    success: false,
    message,
  };

  if (details !== undefined && env.NODE_ENV !== "production") {
    payload.error = details;
  } else if (details !== undefined && statusCode < 500) {
    payload.error = details;
  }

  if (env.NODE_ENV !== "production" && err instanceof Error && err.stack) {
    payload.stack = err.stack;
  }

  // Expected client errors are logged by morgan; only log unexpected server errors.
  if (statusCode >= 500) {
    console.error("[error]", err);
  }
  res.status(statusCode).json(payload);
};
