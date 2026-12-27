import { Router } from "express";
import {
  optionalAuth,
  requireAuth,
  requireApprovedSeller,
  requireRole,
} from "../../middlewares/auth.middleware";
import { validateRequest } from "../../middlewares/validate.middleware";
import {
  browse,
  create,
  getById,
  getMine,
  remove,
  update,
  approve,
  reject,
  feature,
  listPending,
  adminAll,
} from "./listing.controller";
import {
  listingCreateSchema,
  listingIdParamSchema,
  listingQuerySchema,
  listingUpdateSchema,
  myListingsQuerySchema,
  adminListingQuerySchema,
  adminAllListingsQuerySchema,
  adminModerateSchema,
} from "./listing.validator";

const router = Router();

router.get("/", validateRequest({ query: listingQuerySchema }), browse);
router.get(
  "/mine",
  requireAuth,
  requireApprovedSeller,
  validateRequest({ query: myListingsQuerySchema }),
  getMine
);
// Declared before /:id so "admin/all" is not parsed as a listing id.
router.get(
  "/admin/all",
  requireAuth,
  requireRole("admin"),
  validateRequest({ query: adminAllListingsQuerySchema }),
  adminAll
);
// Optional auth lets the owner, admin or an order buyer see non-approved listings.
router.get(
  "/:id",
  optionalAuth,
  validateRequest({ params: listingIdParamSchema }),
  getById
);

router.post(
  "/",
  requireAuth,
  requireApprovedSeller,
  validateRequest({ body: listingCreateSchema }),
  create
);
router.patch(
  "/:id",
  requireAuth,
  requireApprovedSeller,
  validateRequest({ params: listingIdParamSchema, body: listingUpdateSchema }),
  update
);
// Owners, approved sellers, and admins (inappropriate-listing moderation) may delete.
router.delete(
  "/:id",
  requireAuth,
  validateRequest({ params: listingIdParamSchema }),
  remove
);

// Admin moderation endpoints
router.patch(
  "/:id/approve",
  requireAuth,
  requireRole("admin"),
  validateRequest({ params: listingIdParamSchema }),
  approve
);
router.patch(
  "/:id/reject",
  requireAuth,
  requireRole("admin"),
  validateRequest({ params: listingIdParamSchema }),
  reject
);
router.patch(
  "/:id/feature",
  requireAuth,
  requireRole("admin"),
  validateRequest({ params: listingIdParamSchema, body: adminModerateSchema }),
  feature
);

// Admin query endpoints
router.get(
  "/admin/pending",
  requireAuth,
  requireRole("admin"),
  validateRequest({ query: adminListingQuerySchema }),
  listPending
);

export default router;