import { Types } from "mongoose";
import { AppError } from "../../utils/appError";
import { buildPaginationMeta, escapeRegex, parsePagination } from "../../utils/pagination";
import { Listing } from "../listings/listing.model";
import { User } from "./user.model";
import { AdminUsersQuery, UpdateProfileBody } from "./user.validator";

export const getMyProfile = async (userId: string) => {
  const user = await User.findById(userId).select("-__v").lean();
  if (!user) throw new AppError("User not found", 404);
  return user;
};

export const updateMyProfile = async (userId: string, body: UpdateProfileBody) => {
  const user = await User.findById(userId);
  if (!user) throw new AppError("User not found", 404);

  if (body.name !== undefined) user.name = body.name;
  if (body.phone !== undefined) user.phone = body.phone;
  if (body.shippingAddress !== undefined) user.shippingAddress = body.shippingAddress;
  if (body.avatar !== undefined) {
    user.avatar = body.avatar;
    user.image = body.avatar;
  }
  if (body.businessName !== undefined) user.businessName = body.businessName;
  if (body.businessDescription !== undefined) user.businessDescription = body.businessDescription;

  await user.save();
  return user.toObject();
};

export const getWishlist = async (userId: string) => {
  const user = await User.findById(userId).select("wishlist").lean();
  if (!user) throw new AppError("User not found", 404);
  const ids = (user.wishlist || []).filter((id) => Types.ObjectId.isValid(id));
  if (ids.length === 0) return [];

  const listings = await Listing.find({ _id: { $in: ids } })
    .select("title price images location status condition sellerId categoryId")
    .populate("categoryId", "name")
    .populate("sellerId", "name businessName")
    .lean();
  return listings;
};

export const addToWishlist = async (userId: string, listingId: string) => {
  const listing = await Listing.findById(listingId).select("_id status").lean();
  if (!listing) throw new AppError("Listing not found", 404);

  const user = await User.findById(userId);
  if (!user) throw new AppError("User not found", 404);

  if (!user.wishlist.includes(listingId)) {
    user.wishlist.push(listingId);
    await user.save();
  }
  return { wishlist: user.wishlist };
};

export const removeFromWishlist = async (userId: string, listingId: string) => {
  const user = await User.findById(userId);
  if (!user) throw new AppError("User not found", 404);
  user.wishlist = (user.wishlist || []).filter((id) => id !== listingId);
  await user.save();
  return { wishlist: user.wishlist };
};

export const adminListUsers = async (query: AdminUsersQuery) => {
  const filter: Record<string, unknown> = {};
  if (query.role) filter.role = query.role;
  if (query.sellerStatus) filter.sellerStatus = query.sellerStatus;
  if (query.isBanned) filter.isBanned = query.isBanned === "true";
  if (query.search) {
    const rx = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [{ name: rx }, { email: rx }, { businessName: rx }];
  }

  const pg = parsePagination(query.page, query.limit);
  const [items, total] = await Promise.all([
    User.find(filter)
      .select("-__v")
      .sort({ createdAt: -1 })
      .skip(pg.skip)
      .limit(pg.limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  return { items, pagination: buildPaginationMeta(total, pg) };
};

export const adminGetUserById = async (id: string) => {
  const user = await User.findById(id).select("-__v").lean();
  if (!user) throw new AppError("User not found", 404);
  return user;
};

export const adminSetBan = async (id: string, isBanned: boolean, actorId: string) => {
  if (id === actorId) throw new AppError("You cannot ban your own account", 400);
  const user = await User.findById(id);
  if (!user) throw new AppError("User not found", 404);
  if (user.role === "admin") throw new AppError("Admin accounts cannot be banned", 400);
  user.isBanned = isBanned;
  await user.save();
  return user.toObject();
};
