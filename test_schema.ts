import { z } from "zod";

export const myListingsQuerySchema = z.object({
  status: z.enum(["pending", "approved", "rejected", "sold", "active"]).optional(),
  sort: z.enum(["newest", "oldest", "price_asc", "price_desc", "popular"]).default("newest"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

// Test the schema
const test = myListingsQuerySchema.safeParse({
  status: "pending",
  page: 1,
  limit: 10
});

console.log("Schema test result:", test);