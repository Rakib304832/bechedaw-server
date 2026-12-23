import { Router } from "express";
import { z } from "zod";
import { requireAuth, requireRole } from "../../middlewares/auth.middleware";
import { validateRequest } from "../../middlewares/validate.middleware";
import {
  banUserAdmin,
  deleteWishlistItem,
  promoteSellerAdmin,
  getMeProfile,
  getMyWishlist,
  getUserAdmin,
  listUsersAdmin,
  patchMeProfile,
  postWishlistItem,
  verifyUserAdmin,
} from "./user.controller";
import {
  adminBanSchema,
  adminUsersQuerySchema,
  updateProfileSchema,
  userIdParamSchema,
  wishlistItemSchema,
} from "./user.validator";

const router = Router();

const listingIdParamSchema = z.object({
  listingId: z.string().regex(/^[a-f\d]{24}$/i, "Invalid ObjectId"),
});

router.get("/me/profile", requireAuth, getMeProfile);
router.patch("/me/profile", requireAuth, validateRequest({ body: updateProfileSchema }), patchMeProfile);

router.get("/me/wishlist", requireAuth, getMyWishlist);
router.post("/me/wishlist", requireAuth, validateRequest({ body: wishlistItemSchema }), postWishlistItem);
router.delete(
  "/me/wishlist/:listingId",
  requireAuth,
  validateRequest({ params: listingIdParamSchema }),
  deleteWishlistItem
);

// Admin user management
router.get("/", requireAuth, requireRole("admin"), validateRequest({ query: adminUsersQuerySchema }), listUsersAdmin);
router.get("/:id", requireAuth, requireRole("admin"), validateRequest({ params: userIdParamSchema }), getUserAdmin);
router.patch(
  "/:id/verify",
  requireAuth,
  requireRole("admin"),
  validateRequest({ params: userIdParamSchema }),
  verifyUserAdmin
);
router.patch(
  "/:id/promote-seller",
  requireAuth,
  requireRole("admin"),
  validateRequest({ params: userIdParamSchema }),
  promoteSellerAdmin
);
router.patch(
  "/:id/ban",
  requireAuth,
  requireRole("admin"),
  validateRequest({ params: userIdParamSchema, body: adminBanSchema }),
  banUserAdmin
);

export default router;
