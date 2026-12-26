import { Request, Response } from "express";
import { sendSuccess, sendError } from "../../utils/apiResponse";
import { adminDashboardService } from "./admin.service";

export const adminDashboardStatsController = {
  dashboardOverview: async (_req: Request, res: Response) => {
    try {
      const stats = await adminDashboardService.getDashboardStats();
      return sendSuccess(res, stats, "Dashboard statistics retrieved");
    } catch (error) {
      console.error("Dashboard overview failed:", error);
      return sendError(
        res,
        "Failed to load dashboard statistics",
        500,
        error instanceof Error ? error.message : "Unknown error"
      );
    }
  },
};
