import { Request, Response } from "express";
import { AppError } from "../../utils/appError";
import { sendError, sendSuccess } from "../../utils/apiResponse";
import { adminSellerService } from "./admin.seller.service";

export const adminSellerController = {
  listSellers: async (req: Request, res: Response) => {
    try {
      const raw = req.query.status;
      const status =
        raw === "pending" || raw === "approved" || raw === "rejected" ? raw : undefined;
      const sellers = await adminSellerService.listSellers(status);
      return sendSuccess(res, sellers, "Seller applications retrieved");
    } catch (error) {
      console.error("List sellers failed:", error);
      return sendError(
        res,
        "Failed to retrieve sellers",
        500,
        error instanceof Error ? error.message : "Unknown error"
      );
    }
  },

  reviewApplication: async (req: Request, res: Response) => {
    try {
      const { applicationId, action } = req.body as {
        applicationId?: string;
        action?: "approve" | "reject";
      };

      if (!applicationId || (action !== "approve" && action !== "reject")) {
        throw new AppError("applicationId and action('approve'|'reject') are required", 400);
      }
      if (!req.user?._id) {
        throw new AppError("Authentication required", 401);
      }

      const result = await adminSellerService.reviewApplication(
        applicationId,
        action,
        String(req.user._id)
      );
      return sendSuccess(res, result, `Seller application ${action}d`);
    } catch (error) {
      if (error instanceof AppError) {
        return sendError(res, error.message, error.statusCode);
      }
      console.error("Review application failed:", error);
      return sendError(res, "Failed to review seller application", 500);
    }
  },

  // Convenience wrappers (kept because routes expose them)
  approveApplication: async (req: Request, res: Response) => {
    req.body = { ...(req.body || {}), action: "approve" };
    return adminSellerController.reviewApplication(req, res);
  },

  rejectApplication: async (req: Request, res: Response) => {
    req.body = { ...(req.body || {}), action: "reject" };
    return adminSellerController.reviewApplication(req, res);
  },
};
