import { z } from "zod";

export const categoryCreateSchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(1000).optional(),
  image: z.string().trim().max(500).optional(),
  isActive: z.boolean().optional(),
});

export const categoryUpdateSchema = categoryCreateSchema
  .partial()
  .extend({ isActive: z.boolean().optional() });

export const categoryIdParamSchema = z.object({
  id: z.string().regex(/^[a-f\d]{24}$/i, "Invalid category id"),
});

export const categoryListQuerySchema = z.object({
  isActive: z.enum(["true", "false"]).optional(),
});

export type CategoryCreateBody = z.infer<typeof categoryCreateSchema>;
export type CategoryUpdateBody = z.infer<typeof categoryUpdateSchema>;
