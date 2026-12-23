import crypto from "crypto";
import Stripe from "stripe";
import { env } from "../../config/env";
import { AppError } from "../../utils/appError";
import { buildPaginationMeta, parsePagination } from "../../utils/pagination";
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

export const initiateStripePayment = async (
  buyerId: string,
  body: PaymentInitiateBody
) => {
  const s = assertStripe();
  const order = await Order.findById(body.orderId);
  if (!order) throw new AppError("Order not found", 404);
  if (order.buyerId.toString() !== buyerId) {
    throw new AppError("You are not allowed to pay for this order", 403);
  }
  if (order.paymentStatus === "paid") {
    throw new AppError("Order is already paid", 409);
  }
  if (["cancelled", "refunded"].includes(order.status)) {
    throw new AppError("Cannot pay for a cancelled/refunded order", 400);
  }

  const intent = await s.paymentIntents.create({
    amount: Math.round(order.amount * 100),
    currency: "bdt",
    metadata: {
      orderId: order._id.toString(),
      buyerId,
    },
    automatic_payment_methods: { enabled: true },
  });

  const payment = await Payment.create({
    orderId: order._id,
    transactionId: intent.id,
    amount: order.amount,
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
  if (!env.SSLCOMMERZ_STORE_ID || !env.SSLCOMMERZ_STORE_PASS) {
    throw new AppError(
      "SSLCommerz is not configured. Set SSLCOMMERZ_STORE_ID and SSLCOMMERZ_STORE_PASS.",
      503
    );
  }

  const order = await Order.findById(body.orderId).populate("buyerId", "name email");
  if (!order) throw new AppError("Order not found", 404);
  if (order.buyerId._id?.toString?.() !== buyerId && order.buyerId.toString() !== buyerId) {
    throw new AppError("You are not allowed to pay for this order", 403);
  }
  if (order.paymentStatus === "paid") throw new AppError("Order is already paid", 409);
  if (["cancelled", "refunded"].includes(order.status)) {
    throw new AppError("Cannot pay for a cancelled/refunded order", 400);
  }

  const tranId = makeTxnId("ssl");
  const payment = await Payment.create({
    orderId: order._id,
    transactionId: tranId,
    amount: order.amount,
    method: "sslcommerz",
    status: "pending",
    gatewayResponse: { initiated: true },
  });

  // Return initiation payload; actual redirect URL is created by the client-side
  // integration or a dedicated gateway call in a deployed environment.
  return {
    payment,
    transactionId: tranId,
    gateway: "sslcommerz",
    message:
      "SSLCommerz payment record created. Complete the gateway redirect using these credentials on the client/integration layer.",
  };
};

const markPaid = async (orderId: string, transactionId: string, gatewayResponse: unknown) => {
  const payment = await Payment.findOneAndUpdate(
    { transactionId },
    { status: "paid", gatewayResponse },
    { new: true }
  );
  if (payment) {
    const order = await Order.findByIdAndUpdate(
      payment.orderId,
      { paymentStatus: "paid", status: "confirmed" },
      { new: true }
    );
    if (order) {
      void sendNotification({
        userId: order.buyerId.toString(),
        type: "payment",
        title: "Payment confirmed",
        body: `Payment of ${order.amount} BDT was confirmed.`,
        entityId: payment._id,
      }).catch(() => undefined);
    }
    return payment;
  }
  // Fallback: locate by order
  const fallback = await Payment.findOneAndUpdate(
    { orderId, status: "pending" },
    { status: "paid", transactionId, gatewayResponse },
    { new: true }
  );
  if (fallback) {
    const order = await Order.findByIdAndUpdate(
      fallback.orderId,
      { paymentStatus: "paid", status: "confirmed" },
      { new: true }
    );
    if (order) {
      void sendNotification({
        userId: order.buyerId.toString(),
        type: "payment",
        title: "Payment confirmed",
        body: `Payment of ${order.amount} BDT was confirmed.`,
        entityId: fallback._id,
      }).catch(() => undefined);
    }
  }
  return fallback;
};

const markFailed = async (transactionId: string, gatewayResponse: unknown) => {
  const payment = await Payment.findOneAndUpdate(
    { transactionId },
    { status: "failed", gatewayResponse },
    { new: true }
  );
  if (payment) {
    const order = await Order.findByIdAndUpdate(
      payment.orderId,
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
    await markPaid(pi.metadata?.orderId ?? "", pi.id, pi);
  } else if (event.type === "payment_intent.payment_failed") {
    const pi = event.data.object as Stripe.PaymentIntent;
    await markFailed(pi.id, pi);
  }

  return { received: true, type: event.type };
};

// SSLCommerz sends IPN/validation as form-encoded or JSON depending on integration.
export const handleSslcommerzIpn = async (payload: Record<string, unknown>) => {
  const tranId = String(payload.tran_id ?? "");
  const status = String(payload.status ?? "").toUpperCase();
  const orderId = String(payload.value_a ?? payload.order_id ?? ""); // pass orderId as value_a if desired

  if (!tranId) throw new AppError("Missing tran_id", 400);

  // Basic verification: store_id must match when configured.
  if (env.SSLCOMMERZ_STORE_ID && payload.store_id && String(payload.store_id) !== env.SSLCOMMERZ_STORE_ID) {
    throw new AppError("Invalid store_id", 400);
  }

  if (["VALID", "VALIDATED", "SUCCESS"].includes(status)) {
    await markPaid(orderId, tranId, payload);
    // Also confirm the order
    const payment = await Payment.findOne({ transactionId: tranId });
    if (payment) {
      await Order.findByIdAndUpdate(payment.orderId, { paymentStatus: "paid", status: "confirmed" });
    }
    return { received: true, status: "paid" };
  }

  if (["FAILED", "CANCELLED", "UNATTEMPTED", "EXPIRED"].includes(status)) {
    await markFailed(tranId, payload);
    return { received: true, status: "failed" };
  }

  // Pending/other: record but don't flip order
  await Payment.findOneAndUpdate({ transactionId: tranId }, { gatewayResponse: payload });
  return { received: true, status: status.toLowerCase() || "pending" };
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
      .populate("orderId", "amount status paymentStatus buyerId sellerId")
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
