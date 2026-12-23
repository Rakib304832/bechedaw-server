import { Router } from "express";
import { requireApprovedSeller, requireAuth, requireRole } from "../../middlewares/auth.middleware";
import { adminOverview, sellerOverview, userOverview } from "./analytics.controller";

const router = Router();

router.get("/admin/overview", requireAuth, requireRole("admin"), adminOverview);
router.get("/seller/overview", requireAuth, requireApprovedSeller, sellerOverview);
router.get("/user/overview", requireAuth, userOverview);

export default router;
