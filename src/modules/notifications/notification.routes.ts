import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.middleware";
import { validateRequest } from "../../middlewares/validate.middleware";
import { list, markAllRead, markRead } from "./notification.controller";
import {
  notificationIdParamSchema,
  notificationListQuerySchema,
} from "./notification.validator";

const router = Router();

router.get("/", requireAuth, validateRequest({ query: notificationListQuerySchema }), list);
router.patch("/read-all", requireAuth, markAllRead);
router.patch(
  "/:id/read",
  requireAuth,
  validateRequest({ params: notificationIdParamSchema }),
  markRead
);

export default router;
