import { Request, Response } from "express";
import { sendSuccess } from "../../utils/apiResponse";
import {
  createReview,
  deleteReview,
  getReviewById,
  listAllReviews,
  listListingReviews,
  listMyReviews,
  listRecentReviews,
  listSellerReviews,
} from "./review.service";
import {
  ReviewAdminQuery,
  ReviewCreateBody,
  ReviewListQuery,
  ReviewRecentQuery,
} from "./review.validator";

export const create = async (req: Request, res: Response) => {
  const review = await createReview(
    req.user!._id.toString(),
    req.body as ReviewCreateBody
  );
  return sendSuccess(res, review, "Review created", 201);
};

export const myReviews = async (req: Request, res: Response) => {
  const result = await listMyReviews(
    req.user!._id.toString(),
    req.query as unknown as ReviewListQuery
  );
  return sendSuccess(res, result, "Your reviews retrieved");
};

export const sellerReviews = async (req: Request, res: Response) => {
  const result = await listSellerReviews(
    req.params.sellerId as string,
    req.query as unknown as ReviewListQuery
  );
  return sendSuccess(res, result, "Seller reviews retrieved");
};

export const listingReviews = async (req: Request, res: Response) => {
  const result = await listListingReviews(
    req.params.listingId as string,
    req.query as unknown as ReviewListQuery
  );
  return sendSuccess(res, result, "Listing reviews retrieved");
};

export const adminReviews = async (req: Request, res: Response) => {
  const result = await listAllReviews(
    req.query as unknown as ReviewAdminQuery
  );
  return sendSuccess(res, result, "All reviews retrieved");
};

export const adminDeleteReview = async (req: Request, res: Response) => {
  const review = await deleteReview(req.params.id as string);
  return sendSuccess(res, review, "Review removed");
};

export const recentReviews = async (req: Request, res: Response) => {
  const result = await listRecentReviews(
  req.query as unknown as ReviewRecentQuery
  );
  return sendSuccess(res, result, "Recent reviews retrieved");
};

export const getById = async (req: Request, res: Response) => {
  const review = await getReviewById(req.params.id as string);
  return sendSuccess(res, review, "Review retrieved");
};
