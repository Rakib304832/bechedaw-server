import { Request, Response } from "express";
import { sendSuccess } from "../../utils/apiResponse";
import {
  getPaymentById,
  handleSslcommerzCancel,
  handleSslcommerzFail,
  handleSslcommerzIpn,
  handleSslcommerzSuccess,
  handleStripeWebhook,
  initiateSslcommerzPayment,
  initiateStripePayment,
  listAllPayments,
  listMyPayments,
  listSellerPayments,
  refundPayment,
} from "./payment.service";
import { PaymentInitiateBody, PaymentListQuery } from "./payment.validator";

export const stripeInitiate = async (req: Request, res: Response) => {
  const result = await initiateStripePayment(
    req.user!._id.toString(),
    req.body as PaymentInitiateBody
  );
  return sendSuccess(res, result, "Stripe payment initiated", 201);
};

export const sslcommerzInitiate = async (req: Request, res: Response) => {
  const result = await initiateSslcommerzPayment(
    req.user!._id.toString(),
    req.body as PaymentInitiateBody
  );
  return sendSuccess(res, result, "SSLCommerz payment initiated", 201);
};

export const stripeWebhook = async (req: Request, res: Response) => {
  const signature = req.headers["stripe-signature"] as string | undefined;
  const raw = req.body as Buffer; // mounted with express.raw at app level
  const result = await handleStripeWebhook(raw, signature);
  return sendSuccess(res, result, "Webhook received");
};

export const sslcommerzIpn = async (req: Request, res: Response) => {
  const result = await handleSslcommerzIpn(req.body as Record<string, unknown>);
  return sendSuccess(res, result, "IPN received");
};

export const sslcommerzSuccess = async (req: Request, res: Response) => {
  const result = await handleSslcommerzSuccess(req.body as Record<string, unknown>);
  return res.redirect(303, result.redirectUrl);
};

export const sslcommerzFail = async (req: Request, res: Response) => {
  const result = await handleSslcommerzFail(req.body as Record<string, unknown>);
  return res.redirect(303, result.redirectUrl);
};

export const sslcommerzCancel = async (req: Request, res: Response) => {
  const result = await handleSslcommerzCancel(req.body as Record<string, unknown>);
  return res.redirect(303, result.redirectUrl);
};

export const myPayments = async (req: Request, res: Response) => {
  const result = await listMyPayments(
    req.user!._id.toString(),
    req.query as unknown as PaymentListQuery
  );
  return sendSuccess(res, result, "Payments retrieved");
};

export const sellerPayments = async (req: Request, res: Response) => {
  const result = await listSellerPayments(
    req.user!._id.toString(),
    req.query as unknown as PaymentListQuery
  );
  return sendSuccess(res, result, "Payments retrieved");
};

export const adminPayments = async (req: Request, res: Response) => {
  const result = await listAllPayments(req.query as unknown as PaymentListQuery);
  return sendSuccess(res, result, "Payments retrieved");
};

export const refund = async (req: Request, res: Response) => {
  const payment = await refundPayment(req.params.id as string);
  return sendSuccess(res, payment, "Payment refunded");
};

export const getById = async (req: Request, res: Response) => {
  const payment = await getPaymentById(req.params.id as string, {
    id: req.user!._id.toString(),
    role: req.user!.role,
  });
  return sendSuccess(res, payment, "Payment retrieved");
};
