import { NextFunction, Request, Response } from "express";
import { ZodTypeAny } from "zod";
import { AppError } from "../utils/appError";

type RequestSchemas = {
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
};

const setRequestValue = (
  req: Request,
  key: "body" | "query" | "params",
  value: unknown
) => {
  // Express 5 may define req.query as a getter; redefine to hold validated value.
  Object.defineProperty(req, key, {
    value,
    writable: true,
    configurable: true,
    enumerable: true,
  });
};

const firstIssueMessage = (issues: { path: PropertyKey[]; message: string }[]) => {
  const first = issues[0];
  if (!first) return "Validation failed";
  const path = first.path?.length ? `${first.path.join(".")}: ` : "";
  return `${path}${first.message}`;
};

export const validateRequest = (schemas: RequestSchemas) => {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      if (schemas.body) {
        const parsed = schemas.body.safeParse(req.body);
        if (!parsed.success) {
          const msg = firstIssueMessage(parsed.error.issues);
          return next(
            new AppError(`Validation failed (body): ${msg}`, 400, parsed.error.flatten())
          );
        }
        setRequestValue(req, "body", parsed.data);
      }

      if (schemas.query) {
        const parsed = schemas.query.safeParse(req.query);
        if (!parsed.success) {
          const msg = firstIssueMessage(parsed.error.issues);
          return next(
            new AppError(`Validation failed (query): ${msg}`, 400, parsed.error.flatten())
          );
        }
        setRequestValue(req, "query", parsed.data);
      }

      if (schemas.params) {
        const parsed = schemas.params.safeParse(req.params);
        if (!parsed.success) {
          const msg = firstIssueMessage(parsed.error.issues);
          return next(
            new AppError(`Validation failed (params): ${msg}`, 400, parsed.error.flatten())
          );
        }
        setRequestValue(req, "params", parsed.data);
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};
