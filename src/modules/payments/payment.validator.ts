import { z } from "zod";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid ObjectId");

export const paymentInitiateSchema = z.object({
  orderId: objectId,
});

export const paymentIdParamSchema = z.object({ id: objectId });

export const paymentListQuerySchema = z.object({
  status: z.enum(["pending", "paid", "failed", "refunded"]).optional(),
  method: z.enum(["stripe", "sslcommerz"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export type PaymentInitiateBody = z.infer<typeof paymentInitiateSchema>;
export type PaymentListQuery = z.infer<typeof paymentListQuerySchema>;
