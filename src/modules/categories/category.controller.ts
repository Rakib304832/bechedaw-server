import { Request, Response } from "express";
import { sendSuccess } from "../../utils/apiResponse";
import {
  createCategory,
  deleteCategory,
  listCategories,
  updateCategory,
} from "./category.service";
import {
  CategoryCreateBody,
  CategoryUpdateBody,
  categoryListQuerySchema,
} from "./category.validator";

export const getCategories = async (req: Request, res: Response) => {
  const { isActive } = categoryListQuerySchema.parse(req.query);
  const categories = await listCategories(isActive);
  return sendSuccess(res, categories, "Categories retrieved");
};

export const createCategoryHandler = async (req: Request, res: Response) => {
  const category = await createCategory(req.body as CategoryCreateBody);
  return sendSuccess(res, category, "Category created", 201);
};

export const updateCategoryHandler = async (req: Request, res: Response) => {
  const category = await updateCategory(
    String(req.params.id),
    req.body as CategoryUpdateBody
  );
  return sendSuccess(res, category, "Category updated");
};

export const deleteCategoryHandler = async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const category = await deleteCategory(id);
  return sendSuccess(res, category, "Category deleted");
};
