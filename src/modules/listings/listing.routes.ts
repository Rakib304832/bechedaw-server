import { Router } from "express";
import {
  requireApprovedSeller,
  requireAuth,
} from "../../middlewares/auth.middleware";
import { validateRequest } from "../../middlewares/validate.middleware";
import {
  browse,
  create,
  getById,
  getMine,
  remove,
  update,
} from "./listing.controller";
import {
  listingCreateSchema,
  listingIdParamSchema,
  listingQuerySchema,
  listingUpdateSchema,
  myListingsQuerySchema,
} from "./listing.validator";

const router = Router();

router.get("/", validateRequest({ query: listingQuerySchema }), browse);
router.get(
  "/mine",
  requireAuth,
  requireApprovedSeller,
  validateRequest({ query: myListingsQuerySchema }),
  getMine
);
router.get("/:id", validateRequest({ params: listingIdParamSchema }), getById);

router.post(
  "/",
  requireAuth,
  requireApprovedSeller,
  validateRequest({ body: listingCreateSchema }),
  create
);
router.patch(
  "/:id",
  requireAuth,
  requireApprovedSeller,
  validateRequest({ params: listingIdParamSchema, body: listingUpdateSchema }),
  update
);
router.delete(
  "/:id",
  requireAuth,
  requireApprovedSeller,
  validateRequest({ params: listingIdParamSchema }),
  remove
);

export default router;
