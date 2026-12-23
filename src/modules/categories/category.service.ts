import { AppError } from "../../utils/appError";
import { Listing } from "../listings/listing.model";
import { Category } from "./category.model";
import { CategoryCreateBody, CategoryUpdateBody } from "./category.validator";

export const listCategories = async (isActive?: "true" | "false") => {
  const filter = isActive ? { isActive: isActive === "true" } : {};
  return Category.find(filter).sort({ name: 1 }).lean();
};

export const createCategory = async (body: CategoryCreateBody) => {
  const exists = await Category.exists({ name: body.name });
  if (exists) throw new AppError("Category already exists", 409);
  return Category.create(body);
};

export const updateCategory = async (id: string, body: CategoryUpdateBody) => {
  if (body.name) {
    const duplicate = await Category.exists({ name: body.name, _id: { $ne: id } });
    if (duplicate) throw new AppError("Category name already in use", 409);
  }
  const updated = await Category.findByIdAndUpdate(id, body, {
    new: true,
    runValidators: true,
  }).lean();
  if (!updated) throw new AppError("Category not found", 404);
  return updated;
};

export const deleteCategory = async (id: string) => {
  const attached = await Listing.countDocuments({
    categoryId: id,
    isDeleted: { $ne: true },
  });
  if (attached > 0) {
    throw new AppError(
      `Cannot delete category: ${attached} listing(s) are attached to it`,
      409
    );
  }

  const deleted = await Category.findByIdAndDelete(id).lean();
  if (!deleted) throw new AppError("Category not found", 404);
  return deleted;
};
