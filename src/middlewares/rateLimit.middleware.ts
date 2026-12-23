import { NextFunction, Request, Response } from "express";
import { AppError } from "../utils/appError";

type Bucket = {
  count: number;
  resetAt: number;
};

const store = new Map<string, Bucket>();

// Best-effort per-IP rate limiting. Single-instance in-memory store;
// replace with Redis in horizontally scaled production deployments.
export const rateLimit = (max: number, windowMs: number) => {
  return (req: Request, _res: Response, next: NextFunction) => {
    const key = req.ip || req.socket.remoteAddress || "unknown";
    const now = Date.now();
    const existing = store.get(key);

    if (!existing || existing.resetAt <= now) {
      store.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    existing.count += 1;
    if (existing.count > max) {
      const retryAfterSeconds = Math.ceil((existing.resetAt - now) / 1000);
      return next(
        new AppError(`Too many requests. Try again in ${retryAfterSeconds}s.`, 429)
      );
    }

    next();
  };
};

// Periodic cleanup so the map does not grow unbounded.
const timer = setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of store.entries()) {
    if (bucket.resetAt <= now) store.delete(key);
  }
}, 60_000);
timer.unref();
