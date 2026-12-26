import { Router } from "express";
import {
  requireApprovedSeller,
  requireAuth,
  requireRole,
} from "../../middlewares/auth.middleware";
import { validateRequest } from "../../middlewares/validate.middleware";
import {
  adminPayments,
  getById,
  myPayments,
  refund,
  sellerPayments,
  sslcommerzCancel,
  sslcommerzFail,
  sslcommerzInitiate,
  sslcommerzIpn,
  sslcommerzSuccess,
  stripeInitiate,
  stripeWebhook,
} from "./payment.controller";
import {
  paymentIdParamSchema,
  paymentInitiateSchema,
  paymentListQuerySchema,
} from "./payment.validator";

const router = Router();

// Authenticated initiation endpoints
router.post(
  "/stripe/initiate",
  requireAuth,
  validateRequest({ body: paymentInitiateSchema }),
  stripeInitiate
);
router.post(
  "/sslcommerz/initiate",
  requireAuth,
  validateRequest({ body: paymentInitiateSchema }),
  sslcommerzInitiate
);

// Webhooks / gateway callbacks (no auth; verified server-side).
// Stripe raw body is mounted at app level for this exact path.
router.post("/stripe/webhook", stripeWebhook);
router.post("/sslcommerz/ipn", sslcommerzIpn);
router.post("/sslcommerz/success", sslcommerzSuccess);
router.post("/sslcommerz/fail", sslcommerzFail);
router.post("/sslcommerz/cancel", sslcommerzCancel);

router.get(
  "/mine",
  requireAuth,
  validateRequest({ query: paymentListQuerySchema }),
  myPayments
);
router.get(
  "/seller",
  requireAuth,
  requireApprovedSeller,
  validateRequest({ query: paymentListQuerySchema }),
  sellerPayments
);
router.get(
  "/admin/all",
  requireAuth,
  requireRole("admin"),
  validateRequest({ query: paymentListQuerySchema }),
  adminPayments
);
router.post(
  "/:id/refund",
  requireAuth,
  requireRole("admin"),
  validateRequest({ params: paymentIdParamSchema }),
  refund
);
router.get(
  "/:id",
  requireAuth,
  validateRequest({ params: paymentIdParamSchema }),
  getById
);

export default router;
