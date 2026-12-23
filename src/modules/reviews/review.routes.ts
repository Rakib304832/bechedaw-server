import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.middleware";
import { validateRequest } from "../../middlewares/validate.middleware";
import {
  create,
  getById,
  listingReviews,
  myReviews,
  sellerReviews,
} from "./review.controller";
import {
  listingIdParamSchema,
  reviewCreateSchema,
  reviewIdParamSchema,
  reviewListQuerySchema,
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
router.get("/:id", validateRequest({ params: reviewIdParamSchema }), getById);

export default router;
