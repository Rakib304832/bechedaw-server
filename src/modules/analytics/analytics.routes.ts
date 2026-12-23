import { Router } from "express";
import { requireApprovedSeller, requireAuth, requireRole } from "../../middlewares/auth.middleware";
import { adminOverview, sellerOverview } from "./analytics.controller";

const router = Router();

router.get("/admin/overview", requireAuth, requireRole("admin"), adminOverview);
router.get("/seller/overview", requireAuth, requireApprovedSeller, sellerOverview);

export default router;
