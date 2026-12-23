import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/auth.middleware";
import { validateRequest } from "../../middlewares/validate.middleware";
import {
  adminPayments,
  getById,
  myPayments,
  sslcommerzInitiate,
  sslcommerzIpn,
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

// Webhooks (no auth; verified by signature/store id).
// Stripe raw body is mounted at app level for this exact path.
router.post("/stripe/webhook", stripeWebhook);
router.post("/sslcommerz/ipn", sslcommerzIpn);

router.get(
  "/mine",
  requireAuth,
  validateRequest({ query: paymentListQuerySchema }),
  myPayments
);
router.get(
  "/admin/all",
  requireAuth,
  requireRole("admin"),
  validateRequest({ query: paymentListQuerySchema }),
  adminPayments
);
router.get(
  "/:id",
  requireAuth,
  validateRequest({ params: paymentIdParamSchema }),
  getById
);

export default router;
