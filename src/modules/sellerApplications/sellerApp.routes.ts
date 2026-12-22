import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/auth.middleware";
import { validateRequest } from "../../middlewares/validate.middleware";
import {
  approve,
  list,
  mine,
  reject,
  submit,
} from "./sellerApp.controller";
import {
  sellerAppCreateSchema,
  sellerAppIdParamSchema,
  sellerAppQuerySchema,
} from "./sellerApp.validator";

const router = Router();

router.post(
  "/",
  requireAuth,
  validateRequest({ body: sellerAppCreateSchema }),
  submit
);
router.get("/mine", requireAuth, mine);

// Admin moderation queue
router.get(
  "/",
  requireAuth,
  requireRole("admin"),
  validateRequest({ query: sellerAppQuerySchema }),
  list
);
router.patch(
  "/:id/approve",
  requireAuth,
  requireRole("admin"),
  validateRequest({ params: sellerAppIdParamSchema }),
  approve
);
router.patch(
  "/:id/reject",
  requireAuth,
  requireRole("admin"),
  validateRequest({ params: sellerAppIdParamSchema }),
  reject
);

export default router;
