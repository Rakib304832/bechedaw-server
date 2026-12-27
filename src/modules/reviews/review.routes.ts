import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/auth.middleware";
import { validateRequest } from "../../middlewares/validate.middleware";
import {
  adminDeleteReview,
  adminReviews,
  create,
  getById,
  listingReviews,
  myReviews,
  recentReviews,
  sellerReviews,
} from "./review.controller";
import {
  listingIdParamSchema,
  reviewAdminQuerySchema,
  reviewCreateSchema,
  reviewIdParamSchema,
  reviewListQuerySchema,
  reviewRecentQuerySchema,
  sellerIdParamSchema,
} from "./review.validator";

const router = Router();

router.post("/", requireAuth, validateRequest({ body: reviewCreateSchema }), create);
router.get("/mine", requireAuth, validateRequest({ query: reviewListQuerySchema }), myReviews);
router.get(
  "/seller/:sellerId",
  validateRequest({ params: sellerIdParamSchema, query: reviewListQuerySchema }),
  sellerReviews
);
router.get(
  "/listing/:listingId",
  validateRequest({ params: listingIdParamSchema, query: reviewListQuerySchema }),
  listingReviews
);
// Public recent reviews (declared before /:id to avoid route conflict).
router.get(
  "/recent",
  validateRequest({ query: reviewRecentQuerySchema }),
  recentReviews
);

// Admin review moderation
router.get(
  "/admin/all",
  requireAuth,
  requireRole("admin"),
  validateRequest({ query: reviewAdminQuerySchema }),
  adminReviews
);
router.delete(
  "/admin/:id",
  requireAuth,
  requireRole("admin"),
  validateRequest({ params: reviewIdParamSchema }),
  adminDeleteReview
);

router.get("/:id", validateRequest({ params: reviewIdParamSchema }), getById);

export default router;
