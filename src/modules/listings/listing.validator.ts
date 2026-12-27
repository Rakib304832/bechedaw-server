import { z } from "zod";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid ObjectId");
// Contract requires 1-10 https image URLs; reject empty/http/relative links.
const httpsImage = z
  .string()
  .trim()
  .url("Image must be a valid URL")
  .refine((url) => url.startsWith("https://"), "Image URL must use https");

export const listingCreateSchema = z.object({
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().min(10).max(5000),
  images: z.array(httpsImage).min(1).max(10),
  price: z.coerce.number().gt(0, "Price must be greater than 0").max(1_000_000_000),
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
  status: z.enum(["pending", "approved", "rejected", "sold"]).optional(),
  sort: z
    .enum(["newest", "oldest", "price_asc", "price_desc", "popular"])
    .default("newest"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const adminListingQuerySchema = z.object({
  status: z.enum(["pending", "approved", "rejected", "sold"]).optional(),
  sellerId: objectId.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
  sort: z
    .enum(["newest", "oldest", "price_asc", "price_desc", "popular"])
    .default("newest"),
});

// Contract: featured accepts only { isFeatured: boolean }; .strict() rejects
// attempts to smuggle a status field through this moderation route.
export const adminModerateSchema = z
  .object({
    isFeatured: z.boolean(),
  })
  .strict();

export const adminAllListingsQuerySchema = z.object({
  status: z.enum(["pending", "approved", "rejected", "sold"]).optional(),
  search: z.string().trim().max(200).optional(),
  sort: z
    .enum(["newest", "oldest", "price_asc", "price_desc", "popular"])
    .default("newest"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const listingIdParamSchema = z.object({ id: objectId });

export type ListingCreateBody = z.infer<typeof listingCreateSchema>;
export type ListingUpdateBody = z.infer<typeof listingUpdateSchema>;
export type ListingQuery = z.infer<typeof listingQuerySchema>;
export type MyListingsQuery = z.infer<typeof myListingsQuerySchema>;

export type AdminListingQuery = z.infer<typeof adminListingQuerySchema>;
export type AdminAllListingsQuery = z.infer<typeof adminAllListingsQuerySchema>;
export type AdminModerateBody = z.infer<typeof adminModerateSchema>;
