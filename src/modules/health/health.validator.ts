import { z } from "zod";

export const healthDetailQuerySchema = z.object({
  verbose: z.enum(["true", "false"]).optional(),
});
