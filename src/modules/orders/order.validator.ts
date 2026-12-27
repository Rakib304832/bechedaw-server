import { z } from "zod";

const objectId = z
  .string()
  .trim()
  .regex(/^[a-f\d]{24}$/i, "Invalid ObjectId");

const shippingAddressSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(6).max(30),
  addressLine: z.string().trim().min(5).max(300),
  city: z.string().trim().min(2).max(100),
  postalCode: z.string().trim().max(20).optional().or(z.literal("")),
  country: z.string().trim().max(100).default("Bangladesh"),
});

export const orderCreateSchema = z.object({
  listingId: objectId,
  shippingAddress: shippingAddressSchema,
});

export const orderIdParamSchema = z.object({ id: objectId });

export const orderListQuerySchema = z.object({
  status: z
    .enum(["pending", "confirmed", "shipped", "delivered", "cancelled", "refunded"])
    .optional(),
  paymentStatus: z.enum(["unpaid", "paid", "failed", "refunded"]).optional(),
  // Admin-only filters: order id / buyer / seller search and a date range.
  search: z.string().trim().max(100).optional(),
  dateFrom: z.coerce.date().optional(),
  dateTo: z.coerce.date().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

// Contract PATCH body accepts only these transitions; confirmed is set by
// server-side payment verification and refunded only by the admin refund route.
export const orderStatusUpdateSchema = z.object({
  status: z.enum(["cancelled", "shipped", "delivered"]),
});

export type OrderCreateBody = z.infer<typeof orderCreateSchema>;
export type OrderListQuery = z.infer<typeof orderListQuerySchema>;
export type OrderStatusUpdateBody = z.infer<typeof orderStatusUpdateSchema>;
