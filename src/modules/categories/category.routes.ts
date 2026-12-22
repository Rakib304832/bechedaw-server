import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/auth.middleware";
import { validateRequest } from "../../middlewares/validate.middleware";
import {
  createCategoryHandler,
  deleteCategoryHandler,
  getCategories,
  updateCategoryHandler,
} from "./category.controller";
import {
  categoryCreateSchema,
  categoryIdParamSchema,
  categoryListQuerySchema,
  categoryUpdateSchema,
} from "./category.validator";

const router = Router();

router.get(
  "/",
  validateRequest({ query: categoryListQuerySchema }),
  getCategories
);
router.post(
  "/",
  requireAuth,
  requireRole("admin"),
  validateRequest({ body: categoryCreateSchema }),
  createCategoryHandler
);
router.patch(
  "/:id",
  requireAuth,
  requireRole("admin"),
  validateRequest({ params: categoryIdParamSchema, body: categoryUpdateSchema }),
  updateCategoryHandler
);
router.delete(
  "/:id",
  requireAuth,
  requireRole("admin"),
  validateRequest({ params: categoryIdParamSchema }),
  deleteCategoryHandler
);

export default router;
