import { Request, Response } from "express";
import { AppError } from "../../utils/appError";
import { sendError, sendSuccess } from "../../utils/apiResponse";
import { adminListingService } from "./admin.listing.service";

const getListingId = (req: Request) => {
  const body = req.body as { listingId?: string };
  const id = body.listingId || (req.params.id as string | undefined);
  if (!id) throw new AppError("listingId is required", 400);
  return id;
};

export const adminListingController = {
  listListings: async (_req: Request, res: Response) => {
    try {
      const listings = await adminListingService.listListings();
      return sendSuccess(res, listings, "Listings retrieved");
    } catch (error) {
      console.error("List listings failed:", error);
      return sendError(res, "Failed to retrieve listings", 500);
    }
  },

  approveListing: async (req: Request, res: Response) => {
    try {
      const result = await adminListingService.approveListing(getListingId(req));
      return sendSuccess(res, result, "Listing approved");
    } catch (error) {
      if (error instanceof AppError) return sendError(res, error.message, error.statusCode);
      console.error("Approve listing failed:", error);
      return sendError(res, "Failed to approve listing", 500);
    }
  },

  rejectListing: async (req: Request, res: Response) => {
    try {
      const result = await adminListingService.rejectListing(getListingId(req));
      return sendSuccess(res, result, "Listing rejected");
    } catch (error) {
      if (error instanceof AppError) return sendError(res, error.message, error.statusCode);
      console.error("Reject listing failed:", error);
      return sendError(res, "Failed to reject listing", 500);
    }
  },

  featureListing: async (req: Request, res: Response) => {
    try {
      const result = await adminListingService.featureListing(getListingId(req));
      return sendSuccess(res, result, "Listing featured");
    } catch (error) {
      if (error instanceof AppError) return sendError(res, error.message, error.statusCode);
      console.error("Feature listing failed:", error);
      return sendError(res, "Failed to feature listing", 500);
    }
  },

  unfeatureListing: async (req: Request, res: Response) => {
    try {
      const result = await adminListingService.unfeatureListing(getListingId(req));
      return sendSuccess(res, result, "Listing unfeatured");
    } catch (error) {
      if (error instanceof AppError) return sendError(res, error.message, error.statusCode);
      console.error("Unfeature listing failed:", error);
      return sendError(res, "Failed to unfeature listing", 500);
    }
  },
};
