import { z } from "zod";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid ObjectId");

export const reviewCreateSchema = z.object({
  orderId: objectId,
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().max(2000).optional(),
});

export const reviewListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const reviewAdminQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  rating: z.coerce.number().int().min(1).max(5).optional(),
  sellerId: objectId.optional(),
  listingId: objectId.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

// Public recent reviews query.
export const reviewRecentQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(6).default(6),
});

export const reviewIdParamSchema = z.object({ id: objectId });
export const sellerIdParamSchema = z.object({ sellerId: objectId });
export const listingIdParamSchema = z.object({ listingId: objectId });

export type ReviewCreateBody = z.infer<typeof reviewCreateSchema>;
export type ReviewListQuery = z.infer<typeof reviewListQuerySchema>;
export type ReviewAdminQuery = z.infer<typeof reviewAdminQuerySchema>;
export type ReviewRecentQuery = z.infer<typeof reviewRecentQuerySchema>;
