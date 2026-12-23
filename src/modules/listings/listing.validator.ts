import { z } from "zod";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid ObjectId");

export const listingCreateSchema = z.object({
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().min(10).max(5000),
  images: z.array(z.string().trim().max(500)).max(10).default([]),
  price: z.coerce.number().min(0).max(1_000_000_000),
  categoryId: objectId,
  condition: z.enum(["new", "like-new", "used", "refurbished"]),
  location: z.string().trim().min(2).max(150),
});

export const listingUpdateSchema = listingCreateSchema.partial();

export const listingQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  categoryId: objectId.optional(),
  sellerId: objectId.optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  condition: z.enum(["new", "like-new", "used", "refurbished"]).optional(),
  location: z.string().trim().max(150).optional(),
  isFeatured: z.enum(["true", "false"]).optional(),
  sort: z
    .enum(["newest", "oldest", "price_asc", "price_desc", "popular"])
    .default("newest"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const myListingsQuerySchema = z.object({
  status: z
    .enum(["pending", "approved", "rejected", "sold", "active"])
    .optional(),
  sort: z
    .enum(["newest", "oldest", "price_asc", "price_desc", "popular"])
    .default("newest"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const adminListingQuerySchema = z.object({
  status: z.enum(["pending", "approved", "rejected", "sold", "active"]).optional(),
  sellerId: objectId.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
  sort: z
    .enum(["newest", "oldest", "price_asc", "price_desc", "popular"])
    .default("newest"),
});

export const adminModerateSchema = z.object({
  status: z.enum(["approved", "rejected", "active", "sold"]),
  isFeatured: z.boolean().optional(),
});

export const listingIdParamSchema = z.object({ id: objectId });

export type ListingCreateBody = z.infer<typeof listingCreateSchema>;
export type ListingUpdateBody = z.infer<typeof listingUpdateSchema>;
export type ListingQuery = z.infer<typeof listingQuerySchema>;
export type MyListingsQuery = z.infer<typeof myListingsQuerySchema>;

export type AdminListingQuery = z.infer<typeof adminListingQuerySchema>;
export type AdminModerateBody = z.infer<typeof adminModerateSchema>;
