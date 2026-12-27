import { Types } from "mongoose";
import { AppError } from "../../utils/appError";
import {
  buildPaginationMeta,
  escapeRegex,
  parsePagination,
} from "../../utils/pagination";
import { Category } from "../categories/category.model";
import { sendNotification } from "../notifications/notification.service";
import { Order } from "../orders/order.model";
import { expireUnpaidOrders } from "../orders/order.service";
import { Listing } from "./listing.model";
import {
  ListingCreateBody,
  ListingQuery,
  ListingUpdateBody,
  MyListingsQuery,
  AdminListingQuery,
  AdminAllListingsQuery,
} from "./listing.validator";

const SORT_MAP: Record<string, Record<string, 1 | -1>> = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  price_asc: { price: 1 },
  price_desc: { price: -1 },
  popular: { views: -1 },
};

const SORT_FIELD_MAP: Record<ListingQuery["sort"], string> = {
  newest: "createdAt",
  oldest: "createdAt",
  price_asc: "price",
  price_desc: "price",
  popular: "views",
};

/**
 * Legacy "active" listings are migrated to the contract's "approved" status.
 * Uses the raw driver so Mongoose's enum validator does not reject the query.
 */
export const migrateLegacyActiveListings = async () => {
  const db = (await import("mongoose")).default.connection.db;
  if (!db) return 0;
  const result = await db
    .collection("listings")
    .updateMany({ status: "active" }, { $set: { status: "approved" } });
  return result.modifiedCount;
};

export const browseListings = async (query: ListingQuery) => {
  // Return listings from expired unpaid orders before showing public results.
  await expireUnpaidOrders();
  const filter: Record<string, unknown> = {
    status: "approved",
    isDeleted: { $ne: true },
  };

  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [{ title: regex }, { description: regex }];
  }
  if (query.categoryId) filter.categoryId = query.categoryId;
  if (query.sellerId) filter.sellerId = query.sellerId;
  if (query.condition) filter.condition = query.condition;
  if (query.location) {
    filter.location = new RegExp(escapeRegex(query.location), "i");
  }
  if (query.isFeatured) filter.isFeatured = query.isFeatured === "true";
  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    filter.price = {
      ...(query.minPrice !== undefined ? { $gte: query.minPrice } : {}),
      ...(query.maxPrice !== undefined ? { $lte: query.maxPrice } : {}),
    };
  }

  const paginationOptions = parsePagination(query.page, query.limit);
  const [items, total] = await Promise.all([
    Listing.find(filter)
      .sort(SORT_MAP[query.sort])
      .skip(paginationOptions.skip)
      .limit(paginationOptions.limit)
      .populate("categoryId", "name")
      .populate("sellerId", "name businessName")
      .lean(),
    Listing.countDocuments(filter),
  ]);

  return {
    items,
    pagination: buildPaginationMeta(total, paginationOptions),
  };
};

export const getListingById = async (
  id: string,
  viewer?: { id: string; role: string }
) => {
  await expireUnpaidOrders();
  const listing = await Listing.findById(id)
    .populate("categoryId", "name")
    .populate("sellerId", "name businessName")
    .lean();

  if (!listing) throw new AppError("Listing not found", 404);

  const isPublic = !listing.isDeleted && listing.status === "approved";
  const populatedSeller = listing.sellerId as unknown as {
    _id?: Types.ObjectId;
    toString?: () => string;
  };
  const sellerId =
    populatedSeller?._id?.toString() ?? populatedSeller?.toString?.();
  const isOwner = viewer?.id === sellerId;
  const isAdmin = viewer?.role === "admin";
  // Contract: a buyer who placed an order for this listing may also view it
  // even after it became sold or pending.
  const isOrderBuyer =
    !isPublic && !isOwner && !isAdmin && viewer?.id
      ? Boolean(
          await Order.exists({
            listingId: listing._id,
            buyerId: new Types.ObjectId(viewer.id),
          })
        )
      : false;

  if (!isPublic && !isOwner && !isAdmin && !isOrderBuyer) {
    throw new AppError("Listing not found", 404);
  }

  if (isPublic) {
    await Listing.updateOne({ _id: id }, { $inc: { views: 1 } });
  }

  return listing;
};

export const createListing = async (
  sellerId: string,
  body: ListingCreateBody
) => {
  const category = await Category.findById(body.categoryId).lean();
  if (!category || !category.isActive) {
    throw new AppError("Category not found or inactive", 400);
  }

  return Listing.create({
    ...body,
    sellerId: new Types.ObjectId(sellerId),
    status: "pending",
    isFeatured: false,
  });
};

export const listMyListings = async (
  sellerId: string,
  query: MyListingsQuery
) => {
  const filter: Record<string, unknown> = {
    sellerId: new Types.ObjectId(sellerId),
    isDeleted: { $ne: true },
  };
  if (query.status) filter.status = query.status;

  const paginationOptions = parsePagination(query.page, query.limit);
  const [items, total] = await Promise.all([
    Listing.find(filter)
      .sort(SORT_MAP[query.sort])
      .skip(paginationOptions.skip)
      .limit(paginationOptions.limit)
      .populate("categoryId", "name")
      .lean(),
    Listing.countDocuments(filter),
  ]);

  return {
    items,
    pagination: buildPaginationMeta(total, paginationOptions),
  };
};

export const updateListing = async (
  id: string,
  actor: { id: string; role: string },
  body: ListingUpdateBody
) => {
  const listing = await Listing.findById(id);
  if (!listing) throw new AppError("Listing not found", 404);

  const isOwner = listing.sellerId.toString() === actor.id;
  const isAdmin = actor.role === "admin";
  if (!isOwner && !isAdmin) {
    throw new AppError("You are not allowed to update this listing", 403);
  }

  // Contract: a sold listing cannot be relisted by editing it, and any listing
  // with an open order must stay immutable until that order is settled.
  if (listing.status === "sold") {
    throw new AppError("Sold listings cannot be edited", 409);
  }
  const openOrder = await Order.exists({
    listingId: listing._id,
    status: { $in: ["pending", "confirmed", "shipped"] },
  });
  if (openOrder) {
    throw new AppError("Listing has an open order and cannot be edited", 409);
  }

  if (body.categoryId) {
    const category = await Category.findById(body.categoryId).lean();
    if (!category || !category.isActive) {
      throw new AppError("Category not found or inactive", 400);
    }
  }

  Object.assign(listing, body);
  if (isOwner && !isAdmin) listing.status = "pending";
  await listing.save();
  return listing;
};

export const deleteListing = async (
  id: string,
  actor: { id: string; role: string }
) => {
  const listing = await Listing.findById(id);
  if (!listing) throw new AppError("Listing not found", 404);

  const isOwner = listing.sellerId.toString() === actor.id;
  if (!isOwner && actor.role !== "admin") {
    throw new AppError("You are not allowed to delete this listing", 403);
  }
  if (actor.role !== "admin" && actor.role !== "seller") {
    throw new AppError("Only sellers and admins can delete listings", 403);
  }

  // Soft delete: orders and reviews referencing this listing stay readable.
  listing.isDeleted = true;
  await listing.save();
  return listing;
};

export const approveListing = async (id: string) => {
  const listing = await Listing.findById(id);
  if (!listing) throw new AppError("Listing not found", 404);
  if (listing.status !== "pending") {
    throw new AppError("Only pending listings can be approved", 400);
  }
  listing.status = "approved";
  await listing.save();
  void sendNotification({
    userId: listing.sellerId.toString(),
    type: "listing",
    title: "Listing approved",
    body: `"${listing.title}" is now live on Bechedaw.`,
    entityId: listing._id,
  }).catch(() => undefined);
  return listing;
};

export const rejectListing = async (id: string) => {
  const listing = await Listing.findById(id);
  if (!listing) throw new AppError("Listing not found", 404);
  if (listing.status !== "pending") {
    throw new AppError("Only pending listings can be rejected", 400);
  }
  listing.status = "rejected";
  await listing.save();
  void sendNotification({
    userId: listing.sellerId.toString(),
    type: "listing",
    title: "Listing rejected",
    body: `"${listing.title}" was rejected by moderation.`,
    entityId: listing._id,
  }).catch(() => undefined);
  return listing;
};

export const featureListing = async (id: string, feature: boolean) => {
  const listing = await Listing.findById(id);
  if (!listing) throw new AppError("Listing not found", 404);
  listing.isFeatured = feature;
  await listing.save();
  return listing;
};

export const listAllAdminListings = async (query: AdminAllListingsQuery) => {
  const filter: Record<string, unknown> = { isDeleted: { $ne: true } };
  if (query.status) filter.status = query.status;
  if (query.search) {
    const rx = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [{ title: rx }, { description: rx }];
  }

  const paginationOptions = parsePagination(query.page, query.limit);
  const [items, total] = await Promise.all([
    Listing.find(filter)
      .sort(SORT_MAP[query.sort])
      .skip(paginationOptions.skip)
      .limit(paginationOptions.limit)
      .populate("categoryId", "name")
      .populate("sellerId", "name businessName")
      .lean(),
    Listing.countDocuments(filter),
  ]);

  return { items, pagination: buildPaginationMeta(total, paginationOptions) };
};

export const listPendingListings = async (query: AdminListingQuery) => {
  const filter: Record<string, unknown> = {
    status: "pending",
    isDeleted: { $ne: true },
  };

  const paginationOptions = parsePagination(query.page, query.limit);
  const [items, total] = await Promise.all([
    Listing.find(filter)
      .sort(SORT_MAP[query.sort])
      .skip(paginationOptions.skip)
      .limit(paginationOptions.limit)
      .lean(),
    Listing.countDocuments(filter),
  ]);

  return {
    items,
    pagination: buildPaginationMeta(total, paginationOptions),
  };
};
