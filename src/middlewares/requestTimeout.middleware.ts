import { NextFunction, Request, Response } from "express";

const DEFAULT_TIMEOUT_MS = 25_000;

/**
 * Ensures a request cannot hang forever (which surfaces in clients as a stuck
 * "Submitting..." state). If the handler takes too long, respond with a clear
 * error unless a response was already sent.
 */
export const requestTimeout = (timeoutMs = DEFAULT_TIMEOUT_MS) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const timer = setTimeout(() => {
      if (res.headersSent || res.writableEnded) return;
      res.status(504).json({
        success: false,
        message:
          "Request timed out. The server took too long to respond. Please try again.",
      });
    }, timeoutMs);

    const clear = () => clearTimeout(timer);
    res.on("finish", clear);
    res.on("close", clear);
    next();
  };
};
