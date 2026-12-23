import { Router } from "express";
import { z } from "zod";
import { validateRequest } from "../../middlewares/validate.middleware";
import { askAssistant } from "./ai.controller";

const router = Router();

const askSchema = z.object({
  question: z.string().trim().min(3).max(1000),
});

router.post("/ask", validateRequest({ body: askSchema }), askAssistant);

export default router;
