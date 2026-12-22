import { Response } from "express";

export type ApiSuccess<T> = {
  success: true;
  message: string;
  data: T;
  meta?: Record<string, unknown>;
};

export type ApiFailure = {
  success: false;
  message: string;
  error?: unknown;
};

export const sendSuccess = <T>(
  res: Response,
  data: T,
  message = "Success",
  statusCode = 200,
  meta?: Record<string, unknown>
) => {
  const payload: ApiSuccess<T> = { success: true, message, data };
  if (meta) payload.meta = meta;
  return res.status(statusCode).json(payload);
};

export const sendError = (
  res: Response,
  message: string,
  statusCode = 500,
  error?: unknown
) => {
  const payload: ApiFailure = { success: false, message };
  if (error !== undefined) payload.error = error;
  return res.status(statusCode).json(payload);
};
