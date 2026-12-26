import { Request, Response } from "express";
import { AppError } from "../../utils/appError";
import { sendError, sendSuccess } from "../../utils/apiResponse";
import { adminUserService } from "./admin.user.service";

export const adminUserController = {
  listUsers: async (_req: Request, res: Response) => {
    try {
      const users = await adminUserService.listUsers();
      return sendSuccess(res, users, "Users retrieved");
    } catch (error) {
      console.error("List users failed:", error);
      return sendError(
        res,
        "Failed to retrieve users",
        500,
        error instanceof Error ? error.message : "Unknown error"
      );
    }
  },

  searchUsers: async (req: Request, res: Response) => {
    try {
      const raw = req.query.search;
      const query = typeof raw === "string" ? raw : "";
      const users = await adminUserService.searchUsers(query);
      return sendSuccess(res, users, "Users retrieved");
    } catch (error) {
      console.error("Search users failed:", error);
      return sendError(
        res,
        "Failed to search users",
        500,
        error instanceof Error ? error.message : "Unknown error"
      );
    }
  },

  banUser: async (req: Request, res: Response) => {
    try {
      const { userId, isBanned } = req.body as { userId?: string; isBanned?: boolean };
      if (!userId || typeof isBanned !== "boolean") {
        throw new AppError("userId and isBanned(boolean) are required", 400);
      }
      const user = await adminUserService.banUser(userId, isBanned);
      return sendSuccess(res, user, isBanned ? "User banned" : "User unbanned");
    } catch (error) {
      if (error instanceof AppError) {
        return sendError(res, error.message, error.statusCode);
      }
      console.error("Ban user failed:", error);
      return sendError(res, "Failed to update user ban status", 500);
    }
  },

  promoteToSeller: async (req: Request, res: Response) => {
    try {
      const { userId } = req.body as { userId?: string };
      if (!userId) throw new AppError("userId is required", 400);
      const user = await adminUserService.promoteToSeller(userId);
      return sendSuccess(res, user, "User promoted to seller");
    } catch (error) {
      if (error instanceof AppError) {
        return sendError(res, error.message, error.statusCode);
      }
      console.error("Promote user failed:", error);
      return sendError(res, "Failed to promote user", 500);
    }
  },
};
