import crypto from "crypto";
import { Types } from "mongoose";
import Stripe from "stripe";
import { env } from "../../config/env";
import { AppError } from "../../utils/appError";
import { buildPaginationMeta, parsePagination } from "../../utils/pagination";
import { Listing } from "../listings/listing.model";
import { Order } from "../orders/order.model";
import { sendNotification } from "../notifications/notification.service";
import { Payment } from "./payment.model";
import { PaymentInitiateBody, PaymentListQuery } from "./payment.validator";

const stripe = env.STRIPE_SECRET_KEY
  ? new Stripe(env.STRIPE_SECRET_KEY)
  : null;

const assertStripe = () => {
  if (!stripe) {
    throw new AppError(
      "Stripe is not configured. Set STRIPE_SECRET_KEY in the environment.",
      503
    );
  }
  return stripe;
};

const makeTxnId = (prefix: string) => `${prefix}_${crypto.randomUUID()}`;

const serverUrl = () => env.BETTER_AUTH_URL || `http://localhost:${env.PORT}`;

const clientBase = () => env.CLIENT_URL.replace(/\/$/, "");

const paymentRedirectUrl = (status: "success" | "fail" | "cancel", orderId?: string) => {
  const url = new URL(`/payment/${status}`, `${clientBase()}/`);
  if (orderId) url.searchParams.set("orderId", orderId);
  return url.toString();
};

const getOrderIdForTransaction = async (tranId: string) => {
  const payment = await Payment.findOne({ transactionId: tranId }).select("orderId").lean();
  return payment?.orderId?.toString();
};

// SSLCommerz uses separate sandbox and live hosts. SSLCOMMERZ_MODE controls
// the target independently of NODE_ENV so deployments can use sandbox creds.
const sslcommerzBaseFor = (mode: "sandbox" | "live") =>
  mode === "live"
    ? "https://securepay.sslcommerz.com"
    : "https://sandbox.sslcommerz.com";

const sslcommerzBase = () => sslcommerzBaseFor(env.SSLCOMMERZ_MODE ?? "sandbox");

const sslcommerzModeHint = () =>
  `Configured SSLCommerz mode: ${env.SSLCOMMERZ_MODE} (${sslcommerzBase()}). ` +
  `Set SSLCOMMERZ_MODE=sandbox|live to match the environment of your Store ID and Store Password, ` +
  `and remove any extra spaces or quotes from SSLCOMMERZ_STORE_ID / SSLCOMMERZ_STORE_PASS.`;

const assertSslcommerz = () => {
  const storeId = env.SSLCOMMERZ_STORE_ID?.trim();
  const storePass = env.SSLCOMMERZ_STORE_PASS?.trim();
  if (!storeId || !storePass) {
    throw new AppError(
      "SSLCommerz is not configured. Set SSLCOMMERZ_STORE_ID and SSLCOMMERZ_STORE_PASS.",
      503
    );
  }
  const looksPlaceholder = /your_|replace|changeme|demo_pass|example/i.test(storeId + " " + storePass);
  if (looksPlaceholder) {
    throw new AppError(
      `SSLCommerz credentials look like placeholders. ${sslcommerzModeHint()}`,
      503
    );
  }
  return { storeId, storePass };
};

const sslcommerzCredentialProblem = (reason: string) => {
  const normalized = reason.toLowerCase();
  return (
    normalized.includes("credential") ||
    normalized.includes("store password") ||
    normalized.includes("store id") ||
    normalized.includes("store_id") ||
    normalized.includes("authentication") ||
    normalized.includes("de-active") ||
    normalized.includes("deactive") ||
    normalized.includes("unauthorized")
  );
};

const sslcommerzGatewayError = (reason: string, modesTried?: string[]) => {
  if (sslcommerzCredentialProblem(reason)) {
    const tried = modesTried?.length
      ? ` Tried: ${modesTried.map((m) => `${m} (${sslcommerzBaseFor(m as "sandbox" | "live")})`).join(", ")}.`
      : "";
    return new AppError(
      `SSLCommerz credential mismatch: ${reason}. ${sslcommerzModeHint()}${tried}`,
      503
    );
  }
  return new AppError(`SSLCommerz initiation failed: ${reason}`, 502);
};

const sslcommerzInitiateSession = async (
  form: URLSearchParams,
  mode: "sandbox" | "live"
) => {
  const response = await fetch(`${sslcommerzBaseFor(mode)}/gwprocess/v4/api.php`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form,
  });
  const data = (await response.json().catch(() => ({}))) as Record<string, any>;
  const reason = String(data.failedreason || data.failedReason || "");
  const ok = response.ok && data.status === "SUCCESS" && Boolean(data.GatewayPageURL);
  return {
    ok,
    data,
    mode,
    reason: reason || (ok ? "" : `Gateway responded with ${response.status}`),
    credentialProblem: sslcommerzCredentialProblem(reason),
  };
};

const assertNoActivePayment = async (orderId: Types.ObjectId) => {
  // Recover initiation attempts that never received a gateway response.
  await Payment.updateMany(
    { orderId, status: "pending", createdAt: { $lt: new Date(Date.now() - 30 * 60 * 1000) } },
    { $set: { status: "failed", gatewayResponse: { reason: "Previous initiation did not complete" } } }
  );
  const paid = await Payment.findOne({ orderId, status: "paid" }).lean();
  if (paid) throw new AppError("Order is already paid", 409);

  // A retry is allowed: supersede any older pending attempt so the new one can proceed.
  // Late success for a superseded attempt is still accepted in markPaid if the order is unpaid.
  await Payment.updateMany(
    { orderId, status: "pending" },
    {
      $set: {
        status: "failed",
        "gatewayResponse.reason": "superseded_by_retry",
        "gatewayResponse.supersededAt": new Date().toISOString(),
      },
    }
  );
};

const assertPayableOrder = (order: any, buyerId: string) => {
  if (!order) throw new AppError("Order not found", 404);
  const buyer = (order.buyerId as any)?._id ?? order.buyerId;
  if (String(buyer) !== buyerId) {
    throw new AppError("You are not allowed to pay for this order", 403);
  }
  if (order.paymentStatus === "paid") {
    throw new AppError("Order is already paid", 409);
  }
  if (["cancelled", "refunded"].includes(order.status)) {
    throw new AppError("Cannot pay for a cancelled/refunded order", 400);
  }
  if (order.status !== "pending") {
    throw new AppError("Only pending orders can be paid", 400);
  }
};

export const initiateStripePayment = async (
  buyerId: string,
  body: PaymentInitiateBody
) => {
  const s = assertStripe();
  const order = await Order.findById(body.orderId);
  assertPayableOrder(order, buyerId);
  await assertNoActivePayment(order!._id);

  // Amount is always taken from the DB order, never from client input.
  const intent = await s.paymentIntents.create({
    amount: Math.round(order!.amount * 100),
    currency: "bdt",
    metadata: {
      orderId: order!._id.toString(),
      buyerId,
    },
    automatic_payment_methods: { enabled: true },
  });

  const payment = await Payment.create({
    orderId: order!._id,
    transactionId: intent.id,
    amount: order!.amount,
    method: "stripe",
    status: "pending",
    gatewayResponse: { paymentIntentId: intent.id, status: intent.status },
  });

  return {
    payment,
    clientSecret: intent.client_secret,
    paymentIntentId: intent.id,
  };
};

export const initiateSslcommerzPayment = async (
  buyerId: string,
  body: PaymentInitiateBody
) => {
  const { storeId, storePass } = assertSslcommerz();

  const order = await Order.findById(body.orderId)
    .populate("buyerId", "name email phone")
    .populate("listingId", "title");
  if (!order) throw new AppError("Order not found", 404);
  const buyer = order.buyerId as any;
  const buyerObjectId = String(buyer?._id ?? buyer);
  assertPayableOrder({ ...order.toObject(), buyerId: buyerObjectId }, buyerId);
  await assertNoActivePayment(order._id);

  const tranId = makeTxnId("ssl");
  const payment = await Payment.create({
    orderId: order._id,
    transactionId: tranId,
    amount: order.amount,
    method: "sslcommerz",
    status: "pending",
    gatewayResponse: { initiated: true },
  });

  const listing = order.listingId as any;
  const form = new URLSearchParams({
    store_id: storeId,
    store_passwd: storePass,
    total_amount: order.amount.toFixed(2),
    currency: "BDT",
    tran_id: tranId,
    // Point gateway callbacks at the server so we can verify before redirecting to the client.
    success_url: `${serverUrl()}/api/v1/payments/sslcommerz/success`,
    fail_url: `${serverUrl()}/api/v1/payments/sslcommerz/fail`,
    cancel_url: `${serverUrl()}/api/v1/payments/sslcommerz/cancel`,
    ipn_url: `${serverUrl()}/api/v1/payments/sslcommerz/ipn`,
    shipping_method: "NO",
    product_name: listing?.title ?? "Bechedaw order",
    product_category: "Marketplace",
    product_profile: "general",
    cus_name: buyer?.name ?? "Bechedaw Buyer",
    cus_email: buyer?.email ?? "buyer@bechedaw.com",
    cus_add1: "N/A",
    cus_city: "Dhaka",
    cus_postcode: "1000",
    cus_country: "Bangladesh",
    cus_phone: buyer?.phone ?? "01700000000",
  });

  const preferredMode: "sandbox" | "live" = env.SSLCOMMERZ_MODE ?? "sandbox";
  const alternateMode: "sandbox" | "live" =
    preferredMode === "sandbox" ? "live" : "sandbox";

  let gateway: Record<string, any> = {};
  let usedMode: "sandbox" | "live" = preferredMode;
  let modesTried: string[] = [];

  try {
    let result = await sslcommerzInitiateSession(form, preferredMode);
    modesTried.push(preferredMode);
    gateway = result.data;
    usedMode = preferredMode;

    // Credentials from the other SSLCommerz environment are a common
    // misconfiguration. Retry once on the alternate host before failing.
    if (!result.ok && result.credentialProblem) {
      const retry = await sslcommerzInitiateSession(form, alternateMode);
      modesTried.push(alternateMode);
      if (retry.ok) {
        result = retry;
        gateway = retry.data;
        usedMode = alternateMode;
        console.warn(
          `[sslcommerz] SSLCOMMERZ_MODE=${preferredMode} rejected the credentials; ` +
            `${alternateMode} succeeded. Set SSLCOMMERZ_MODE=${alternateMode} in .env.`
        );
      }
    }

    if (!result.ok) {
      throw new Error(result.reason);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown gateway error";
    await Payment.updateOne(
      { _id: payment._id },
      { status: "failed", gatewayResponse: { ...gateway, reason: message, attemptedModes: modesTried } }
    );
    // Status is "failed" (not "pending"), so the buyer can retry immediately.
    throw sslcommerzGatewayError(message, modesTried);
  }

  await Payment.updateOne(
    { _id: payment._id },
    { gatewayResponse: { ...gateway, sslcommerzMode: usedMode } }
  );

  return {
    payment,
    transactionId: tranId,
    gateway: "sslcommerz",
    sslcommerzMode: usedMode,
    gatewayUrl: gateway.GatewayPageURL as string,
  };
};

const markPaid = async (transactionId: string, gatewayResponse: unknown) => {
  const payment = await Payment.findOne({ transactionId });
  if (!payment) return null;
  if (payment.status === "paid") return payment;
  // A superseded ("failed") attempt can still be the one the buyer actually
  // paid for; accept it as long as the order itself is still unpaid and pending.

  const existingOrder = await Order.findById(payment.orderId).select("status paymentStatus buyerId").lean();
  if (!existingOrder) return null;
  if (["cancelled", "refunded"].includes(existingOrder.status)) {
    await Payment.updateOne(
      { _id: payment._id },
      { status: "failed", gatewayResponse: { ...(gatewayResponse as object || {}), reason: "order_cancelled" } }
    );
    return null;
  }
  if (existingOrder.paymentStatus === "paid") {
    await Payment.updateOne(
      { _id: payment._id },
      { status: "failed", gatewayResponse: { ...(gatewayResponse as object || {}), reason: "duplicate_payment_for_order" } }
    );
    return null;
  }

  try {
    payment.status = "paid";
    payment.gatewayResponse = gatewayResponse as Record<string, unknown>;
    await payment.save();
  } catch (error: any) {
    // Unique partial index: another payment already settled this order.
    if (error?.code === 11000) {
      await Payment.updateOne(
        { _id: payment._id },
        {
          status: "failed",
          gatewayResponse: { duplicatePaymentForOrder: true },
        }
      );
      return null;
    }
    throw error;
  }

  // Atomic claim: only the first successful payment can confirm a pending, unpaid order.
  const order = await Order.findOneAndUpdate(
    { _id: payment.orderId, paymentStatus: { $ne: "paid" }, status: "pending" },
    { paymentStatus: "paid", status: "confirmed" },
    { new: true }
  );

  if (!order) {
    await Payment.updateOne(
      { _id: payment._id },
      {
        status: "failed",
        gatewayResponse: { duplicatePaymentForOrder: true },
      }
    );
    return null;
  }

  // Invalidate any other pending attempts for the same order.
  await Payment.updateMany(
    { orderId: payment.orderId, _id: { $ne: payment._id }, status: "pending" },
    { $set: { status: "failed", "gatewayResponse.supersededBy": transactionId } }
  );

  void sendNotification({
    userId: order.buyerId.toString(),
    type: "payment",
    title: "Payment confirmed",
    body: `Payment of ${order.amount} BDT was confirmed.`,
    entityId: payment._id,
  }).catch(() => undefined);
  void sendNotification({
    userId: order.sellerId.toString(),
    type: "payment",
    title: "Order paid",
    body: `An order was paid (${order.amount} BDT). Please prepare it for shipment.`,
    entityId: payment._id,
  }).catch(() => undefined);

  return payment;
};

const markFailed = async (transactionId: string, gatewayResponse: unknown) => {
  const payment = await Payment.findOneAndUpdate(
    { transactionId, status: "pending" },
    { status: "failed", gatewayResponse },
    { new: true }
  );
  if (payment) {
    const order = await Order.findOneAndUpdate(
      { _id: payment.orderId, paymentStatus: { $ne: "paid" }, status: { $nin: ["cancelled", "refunded"] } },
      { paymentStatus: "failed" },
      { new: true }
    );
    if (order) {
      void sendNotification({
        userId: order.buyerId.toString(),
        type: "payment",
        title: "Payment failed",
        body: "Your payment could not be completed. Please try again.",
        entityId: payment._id,
      }).catch(() => undefined);
    }
  }
  return payment;
};

export const handleStripeWebhook = async (rawBody: Buffer, signature?: string) => {
  const s = assertStripe();
  if (!env.STRIPE_WEBHOOK_SECRET) {
    throw new AppError("STRIPE_WEBHOOK_SECRET is not configured", 503);
  }
  if (!signature) throw new AppError("Missing Stripe signature", 400);

  let event: Stripe.Event;
  try {
    event = s.webhooks.constructEvent(rawBody, signature, env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    throw new AppError(`Invalid Stripe webhook signature: ${(err as Error).message}`, 400);
  }

  if (event.type === "payment_intent.succeeded") {
    const pi = event.data.object as Stripe.PaymentIntent;
    await markPaid(pi.id, pi);
  } else if (event.type === "payment_intent.payment_failed") {
    const pi = event.data.object as Stripe.PaymentIntent;
    await markFailed(pi.id, pi);
  }

  return { received: true, type: event.type };
};

const validateSslcommerzPayment = async (
  valId: string,
  mode: "sandbox" | "live"
) => {
  const { storeId, storePass } = assertSslcommerz();
  const params = new URLSearchParams({
    val_id: valId,
    store_id: storeId,
    store_passwd: storePass,
    format: "json",
    v: "1",
  });
  const attempt = async (target: "sandbox" | "live") => {
    const response = await fetch(
      `${sslcommerzBaseFor(target)}/validator/api/validationserverAPI.php?${params.toString()}`
    );
    const data = (await response.json().catch(() => ({}))) as Record<string, any>;
    return { response, data };
  };

  let { response, data } = await attempt(mode);
  const reason = String(data.failedreason || data.failedReason || "");
  if (
    (!response.ok || sslcommerzCredentialProblem(reason)) &&
    !["VALID", "VALIDATED"].includes(String(data.status ?? "").toUpperCase())
  ) {
    const alternate: "sandbox" | "live" = mode === "sandbox" ? "live" : "sandbox";
    const retry = await attempt(alternate);
    if (retry.response.ok && ["VALID", "VALIDATED"].includes(String(retry.data.status ?? "").toUpperCase())) {
      data = retry.data;
      response = retry.response;
    }
  }
  if (!response.ok) {
    throw new AppError("SSLCommerz validation request failed", 502);
  }
  return data;
};

const isValidSslcommerzStatus = (status: string) =>
  ["VALID", "VALIDATED"].includes(status.toUpperCase());

const verifySslcommerzPayload = async (payload: Record<string, unknown>) => {
  // Gateway callbacks are public and attacker-controllable: only the tran_id
  // is used to look up our own Payment record, never the posted amount/status.
  const tranId = String(payload.tran_id ?? "");
  const status = String(payload.status ?? "").toUpperCase();
  if (!tranId) throw new AppError("Missing tran_id", 400);

  if (
    env.SSLCOMMERZ_STORE_ID &&
    payload.store_id &&
    String(payload.store_id).trim() !== env.SSLCOMMERZ_STORE_ID.trim()
  ) {
    throw new AppError("Invalid store_id", 400);
  }

  const payment = await Payment.findOne({ transactionId: tranId });
  // Unknown transaction: acknowledge so the gateway does not retry forever.
  if (!payment) return { received: true, status: "ignored", payment: null, tranId };
  if (payment.status === "paid") return { received: true, status: "paid", payment, tranId };

  if (isValidSslcommerzStatus(status)) {
    const valId = String(payload.val_id ?? "");
    if (!valId) throw new AppError("Missing val_id for validation", 400);

    // Never trust the callback/IPN body: verify with the gateway validation API
    // using the same SSLCommerz environment that created the session.
    const recordedMode = (payment.gatewayResponse as Record<string, any> | undefined)
      ?.sslcommerzMode;
    const mode: "sandbox" | "live" =
      recordedMode === "live" || recordedMode === "sandbox"
        ? recordedMode
        : env.SSLCOMMERZ_MODE ?? "sandbox";
    const validation = await validateSslcommerzPayment(valId, mode);
    const validatedStatus = String(validation.status ?? "").toUpperCase();
    if (!isValidSslcommerzStatus(validatedStatus)) {
      throw new AppError("SSLCommerz payment could not be validated", 400);
    }
    if (validation.tran_id && String(validation.tran_id) !== tranId) {
      throw new AppError("SSLCommerz transaction mismatch", 400);
    }
    if (String(validation.currency ?? "BDT").toUpperCase() !== "BDT") {
      throw new AppError("SSLCommerz currency mismatch", 400);
    }
    if (Number(validation.amount) + 0.01 < payment.amount) {
      throw new AppError("SSLCommerz amount mismatch", 400);
    }

    const settled = await markPaid(tranId, { ...payload, validation, verifiedAt: new Date().toISOString() });
    return { received: true, status: settled ? "paid" : "ignored", payment: settled ?? payment, tranId };
  }

  if (["FAILED", "CANCELLED", "UNATTEMPTED", "EXPIRED"].includes(status)) {
    const failed = await markFailed(tranId, payload);
    return { received: true, status: "failed", payment: failed ?? payment, tranId };
  }

  // Pending/other: record but don't flip order
  await Payment.updateOne({ transactionId: tranId }, { gatewayResponse: payload });
  return { received: true, status: status.toLowerCase() || "pending", payment, tranId };
};

// SSLCommerz sends IPN/validation as form-encoded or JSON depending on integration.
export const handleSslcommerzIpn = async (payload: Record<string, unknown>) => {
  const result = await verifySslcommerzPayload(payload);
  return { received: result.received, status: result.status };
};

export const handleSslcommerzSuccess = async (payload: Record<string, unknown>) => {
  // Gateway posts form data to a browser; always redirect (303) to the client
  // even when validation fails, so users never see a raw JSON error page.
  const tranId = String(payload.tran_id ?? "");
  try {
    const result = await verifySslcommerzPayload(payload);
    const orderId =
      (result.payment as any)?.orderId?.toString?.() ||
      (await getOrderIdForTransaction(result.tranId || tranId));
    if (result.status === "paid") {
      return { redirectUrl: paymentRedirectUrl("success", orderId) };
    }
    return { redirectUrl: paymentRedirectUrl("fail", orderId) };
  } catch (error) {
    // Never return JSON to the browser on gateway callback; send user to a safe client page.
    const orderId = tranId ? await getOrderIdForTransaction(tranId) : undefined;
    console.error("[sslcommerz] success callback verification error", error);
    return { redirectUrl: paymentRedirectUrl("fail", orderId) };
  }
};

export const handleSslcommerzFail = async (payload: Record<string, unknown>) => {
  const tranId = String(payload.tran_id ?? "");
  try {
    const result = await verifySslcommerzPayload(payload);
    const orderId =
      (result.payment as any)?.orderId?.toString?.() ||
      (await getOrderIdForTransaction(result.tranId || tranId));
    return { redirectUrl: paymentRedirectUrl("fail", orderId) };
  } catch (error) {
    const orderId = tranId ? await getOrderIdForTransaction(tranId) : undefined;
    console.error("[sslcommerz] fail callback error", error);
    return { redirectUrl: paymentRedirectUrl("fail", orderId) };
  }
};

export const handleSslcommerzCancel = async (payload: Record<string, unknown>) => {
  const tranId = String(payload.tran_id ?? "");
  try {
    const result = await verifySslcommerzPayload(payload);
    const orderId =
      (result.payment as any)?.orderId?.toString?.() ||
      (await getOrderIdForTransaction(result.tranId || tranId));
    // If verification shows it's actually paid (e.g. user hit cancel after pay), honor verified state.
    if (result.status === "paid") return { redirectUrl: paymentRedirectUrl("success", orderId) };
    return { redirectUrl: paymentRedirectUrl("cancel", orderId) };
  } catch (error) {
    const orderId = tranId ? await getOrderIdForTransaction(tranId) : undefined;
    console.error("[sslcommerz] cancel callback error", error);
    return { redirectUrl: paymentRedirectUrl("cancel", orderId) };
  }
};

export const listMyPayments = async (buyerId: string, query: PaymentListQuery) => {
  // Payments are linked via orders owned by buyer
  const orders = await Order.find({ buyerId }).select("_id").lean();
  const orderIds = orders.map((o) => o._id);
  const filter: Record<string, unknown> = { orderId: { $in: orderIds } };
  if (query.status) filter.status = query.status;
  if (query.method) filter.method = query.method;

  const pg = parsePagination(query.page, query.limit);
  const [items, total] = await Promise.all([
    Payment.find(filter)
      .sort({ createdAt: -1 })
      .skip(pg.skip)
      .limit(pg.limit)
      .populate("orderId", "amount status paymentStatus")
      .lean(),
    Payment.countDocuments(filter),
  ]);

  return { items, pagination: buildPaginationMeta(total, pg) };
};

export const listSellerPayments = async (
  sellerId: string,
  query: PaymentListQuery
) => {
  // Payments for orders received by this seller.
  const orders = await Order.find({ sellerId }).select("_id").lean();
  const orderIds = orders.map((o) => o._id);
  const filter: Record<string, unknown> = { orderId: { $in: orderIds } };
  if (query.status) filter.status = query.status;
  if (query.method) filter.method = query.method;

  const pg = parsePagination(query.page, query.limit);
  const [items, total] = await Promise.all([
    Payment.find(filter)
      .sort({ createdAt: -1 })
      .skip(pg.skip)
      .limit(pg.limit)
      .populate({
        path: "orderId",
        select: "amount status paymentStatus buyerId listingId",
        populate: [
          { path: "buyerId", select: "name email" },
          { path: "listingId", select: "title" },
        ],
      })
      .lean(),
    Payment.countDocuments(filter),
  ]);

  return { items, pagination: buildPaginationMeta(total, pg) };
};

export const listAllPayments = async (query: PaymentListQuery) => {
  const filter: Record<string, unknown> = {};
  if (query.status) filter.status = query.status;
  if (query.method) filter.method = query.method;

  const pg = parsePagination(query.page, query.limit);
  const [items, total] = await Promise.all([
    Payment.find(filter)
      .sort({ createdAt: -1 })
      .skip(pg.skip)
      .limit(pg.limit)
      .populate({
        path: "orderId",
        select: "amount status paymentStatus buyerId sellerId",
        populate: [
          { path: "buyerId", select: "name email" },
          { path: "sellerId", select: "name businessName" },
        ],
      })
      .lean(),
    Payment.countDocuments(filter),
  ]);

  return { items, pagination: buildPaginationMeta(total, pg) };
};

export const getPaymentById = async (
  id: string,
  actor: { id: string; role: string }
) => {
  const payment = await Payment.findById(id).populate("orderId").lean();
  if (!payment) throw new AppError("Payment not found", 404);
  const order = payment.orderId as any;
  const isOwner = order?.buyerId?.toString?.() === actor.id;
  const isSeller = order?.sellerId?.toString?.() === actor.id;
  if (!isOwner && !isSeller && actor.role !== "admin") {
    throw new AppError("You are not allowed to view this payment", 403);
  }
  return payment;
};

/**
 * Admin refund. Stripe refunds are sent to the gateway; SSLCommerz refunds are
 * recorded for manual processing (the sandbox has no refund API).
 */
export const refundPayment = async (id: string) => {
  const payment = await Payment.findById(id);
  if (!payment) throw new AppError("Payment not found", 404);
  if (payment.status !== "paid") {
    throw new AppError("Only paid payments can be refunded", 400);
  }

  if (payment.method === "stripe") {
    const s = assertStripe();
    await s.refunds.create({ payment_intent: payment.transactionId });
  }

  payment.status = "refunded";
  payment.gatewayResponse = {
    ...payment.gatewayResponse,
    refundedAt: new Date().toISOString(),
    refundNote:
      payment.method === "stripe"
        ? "Refunded through Stripe"
        : "Marked refunded manually; process in the SSLCommerz merchant panel",
  };
  await payment.save();

  const order = await Order.findByIdAndUpdate(
    payment.orderId,
    { paymentStatus: "refunded", status: "refunded" },
    { new: true }
  );
  if (order) {
    await Listing.updateOne({ _id: order.listingId }, { status: "approved" });
    void sendNotification({
      userId: order.buyerId.toString(),
      type: "payment",
      title: "Payment refunded",
      body: `A refund of ${payment.amount} BDT was issued for your order.`,
      entityId: payment._id,
    }).catch(() => undefined);
    void sendNotification({
      userId: order.sellerId.toString(),
      type: "payment",
      title: "Order refunded",
      body: `Order payment (${payment.amount} BDT) was refunded by admin.`,
      entityId: payment._id,
    }).catch(() => undefined);
  }

  return payment.toObject();
};
