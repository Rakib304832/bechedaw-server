import { z } from "zod";

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().max(30).optional(),
  shippingAddress: z.string().trim().max(500).optional(),
  avatar: z.string().trim().url().max(500).optional(),
  businessName: z.string().trim().max(150).optional(),
  businessDescription: z.string().trim().max(2000).optional(),
});

export const wishlistItemSchema = z.object({
  listingId: z.string().regex(/^[a-f\d]{24}$/i, "Invalid ObjectId"),
});

export const userIdParamSchema = z.object({
  id: z.string().regex(/^[a-f\d]{24}$/i, "Invalid ObjectId"),
});

export const adminUsersQuerySchema = z.object({
  role: z.enum(["admin", "user", "seller"]).optional(),
  sellerStatus: z.enum(["none", "pending", "approved", "rejected"]).optional(),
  isBanned: z.enum(["true", "false"]).optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const adminBanSchema = z.object({
  isBanned: z.boolean(),
});

export type UpdateProfileBody = z.infer<typeof updateProfileSchema>;
export type WishlistItemBody = z.infer<typeof wishlistItemSchema>;
export type AdminUsersQuery = z.infer<typeof adminUsersQuerySchema>;
export type AdminBanBody = z.infer<typeof adminBanSchema>;
