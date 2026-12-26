import { Router } from "express";
import { requireRole } from "../../middlewares/auth.middleware";
import { requireAuth } from "../../middlewares/auth.middleware";
import { adminDashboardController } from "./admin.controller";
import { adminUserController } from "./admin.user.controller";
import { adminSellerController } from "./admin.seller.controller";
import { adminListingController } from "./admin.listing.controller";
import { adminOrderController } from "./admin.order.controller";
import { adminTransactionController } from "./admin.transaction.controller";

const router = Router();

// Public admin routes
router.get("/dashboard", requireAuth, requireRole("admin"), adminDashboardController.dashboardOverview);
router.get("/users", requireAuth, requireRole("admin"), adminUserController.listUsers);
router.get("/users/search", requireAuth, requireRole("admin"), adminUserController.searchUsers);
router.get("/sellers", requireAuth, requireRole("admin"), adminSellerController.listSellers);
router.get("/listings", requireAuth, requireRole("admin"), adminListingController.listListings);
router.get("/orders", requireAuth, requireRole("admin"), adminOrderController.listOrders);
router.get("/transactions", requireAuth, requireRole("admin"), adminTransactionController.listTransactions);
router.get("/reviews", requireAuth, requireRole("admin"), adminOrderController.listReviews);

// Protected admin routes
router.post("/users/ban", requireAuth, requireRole("admin"), adminUserController.banUser);
router.post("/users/promote", requireAuth, requireRole("admin"), adminUserController.promoteToSeller);
router.post("/sellers/review", requireAuth, requireRole("admin"), adminSellerController.reviewApplication);
router.post("/sellers/approve", requireAuth, requireRole("admin"), adminSellerController.approveApplication);
router.post("/sellers/reject", requireAuth, requireRole("admin"), adminSellerController.rejectApplication);
router.post("/listings/approve", requireAuth, requireRole("admin"), adminListingController.approveListing);
router.post("/listings/reject", requireAuth, requireRole("admin"), adminListingController.rejectListing);
router.post("/listings/feature", requireAuth, requireRole("admin"), adminListingController.featureListing);
router.post("/listings/unfeature", requireAuth, requireRole("admin"), adminListingController.unfeatureListing);
router.post("/orders/refund", requireAuth, requireRole("admin"), adminOrderController.refundOrder);
router.post("/orders/:id/status", requireAuth, requireRole("admin"), adminOrderController.updateOrderStatus);

export default router;