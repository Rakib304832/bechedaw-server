import { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { env } from "../config/env";
import { AppError } from "../utils/appError";

// Mongo/Mongoose failures may contain connection details and must never reach an API response.
const isDatabaseError = (error: unknown): boolean => {
  let current = error;
  while (current instanceof Error) {
    // Driver timeouts may arrive wrapped in a plain Error rather than a named Mongo error.
    if (
      /^(mongo|mongoose)/i.test(current.name) ||
      /MongoDB|Mongoose|secureConnect|serverSelectionTimeoutMS|connectTimeoutMS/i.test(
        current.message
      )
    ) {
      return true;
    }
    current = (current as Error & { cause?: unknown }).cause;
  }
  return false;
};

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
  const databaseError = isDatabaseError(err);

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    // Hide database messages and payloads even when wrapped in an operational error.
    message = databaseError ? "Internal server error" : err.message;
    details = databaseError ? undefined : err.details;
  } else if (err instanceof ZodError) {
    statusCode = 400;
    message = "Validation failed";
    details = err.flatten();
  } else if (err instanceof Error) {
    // Hide database errors in every environment; other diagnostics remain development-only.
    message =
      databaseError || env.NODE_ENV === "production"
        ? "Internal server error"
        : err.message;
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

  // A database stack can reveal hosts and driver details, so never serialize it.
  if (!databaseError && env.NODE_ENV !== "production" && err instanceof Error && err.stack) {
    payload.stack = err.stack;
  }

  // Expected client errors are logged by morgan; only log unexpected server errors.
  if (statusCode >= 500 || databaseError) {
    // Keep database diagnostics in server logs instead of exposing them in the response.
    console.error(databaseError ? "[database error]" : "[error]", err);
  }
  res.status(statusCode).json(payload);
};
