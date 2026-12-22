import { z } from "zod";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid ObjectId");

export const sellerAppCreateSchema = z.object({
  businessName: z.string().trim().min(2).max(150),
  businessDescription: z.string().trim().min(20).max(2000),
  nidOrDocument: z.string().trim().min(4).max(500),
});

export const sellerAppQuerySchema = z.object({
  status: z.enum(["pending", "approved", "rejected"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const sellerAppIdParamSchema = z.object({ id: objectId });

export type SellerAppCreateBody = z.infer<typeof sellerAppCreateSchema>;
export type SellerAppQuery = z.infer<typeof sellerAppQuerySchema>;
