import { Router } from "express";
import {
  requireApprovedSeller,
  requireAuth,
  requireRole,
} from "../../middlewares/auth.middleware";
import { validateRequest } from "../../middlewares/validate.middleware";
import {
  adminOrders,
  create,
  getById,
  myOrders,
  sellerOrders,
  updateStatus,
} from "./order.controller";
import {
  orderCreateSchema,
  orderIdParamSchema,
  orderListQuerySchema,
  orderStatusUpdateSchema,
} from "./order.validator";

const router = Router();

router.post("/", requireAuth, validateRequest({ body: orderCreateSchema }), create);
router.get("/mine", requireAuth, validateRequest({ query: orderListQuerySchema }), myOrders);
router.get(
  "/seller",
  requireAuth,
  requireApprovedSeller,
  validateRequest({ query: orderListQuerySchema }),
  sellerOrders
);
router.get(
  "/admin/all",
  requireAuth,
  requireRole("admin"),
  validateRequest({ query: orderListQuerySchema }),
  adminOrders
);
router.get("/:id", requireAuth, validateRequest({ params: orderIdParamSchema }), getById);
router.patch(
  "/:id/status",
  requireAuth,
  validateRequest({ params: orderIdParamSchema, body: orderStatusUpdateSchema }),
  updateStatus
);

export default router;
