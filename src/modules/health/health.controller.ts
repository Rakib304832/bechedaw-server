import { Request, Response } from "express";
import mongoose from "mongoose";
import { sendSuccess } from "../../utils/apiResponse";

export const getHealth = (_req: Request, res: Response) => {
  const state = mongoose.connection.readyState;
  const dbStatus = state === 1 ? "connected" : state === 2 ? "connecting" : "disconnected";
  return sendSuccess(
    res,
    {
      status: state === 1 ? "ok" : "degraded",
      database: dbStatus,
      timestamp: new Date().toISOString(),
      environment: process.env.NODE_ENV ?? "development",
    },
    "Bechedaw API health"
  );
};
