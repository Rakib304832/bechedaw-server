import { Types } from "mongoose";
import { AppError } from "../../utils/appError";
import { buildPaginationMeta, escapeRegex, parsePagination } from "../../utils/pagination";
import { Listing } from "../listings/listing.model";
import { sendNotification } from "../notifications/notification.service";
import { Order } from "../orders/order.model";
import { SellerApplication } from "../sellerApplications/sellerApp.model";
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

  const listings = await Listing.find({
    _id: { $in: ids },
    isDeleted: { $ne: true },
  })
    .select("title price images location status condition sellerId categoryId")
    .populate("categoryId", "name")
    .populate("sellerId", "name businessName")
    .lean();
  return listings;
};

export const addToWishlist = async (userId: string, listingId: string) => {
  const listing = await Listing.findById(listingId)
    .select("_id status isDeleted")
    .lean();
  if (!listing || listing.isDeleted) throw new AppError("Listing not found", 404);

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

  // Detail view: listings, sales summary, recent purchases and recent sales.
  const [listings, sales, recentOrders, recentSales] = await Promise.all([
    Listing.countDocuments({ sellerId: user._id, isDeleted: { $ne: true } }),
    Order.aggregate([
      { $match: { sellerId: user._id } },
      {
        $group: {
          _id: null,
          orders: { $sum: 1 },
          revenue: {
            $sum: {
              $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$amount", 0],
            },
          },
        },
      },
    ]),
    Order.find({ buyerId: user._id })
      .sort({ createdAt: -1 })
      .limit(5)
      .populate("listingId", "title price")
      .lean(),
    Order.find({ sellerId: user._id })
      .sort({ createdAt: -1 })
      .limit(5)
      .populate("listingId", "title price")
      .populate("buyerId", "name email")
      .lean(),
  ]);

  return {
    ...user,
    stats: {
      listings,
      ordersReceived: sales[0]?.orders ?? 0,
      revenue: sales[0]?.revenue ?? 0,
    },
    recentOrders,
    recentSales,
  };
};

export const adminPromoteSeller = async (id: string, actorId: string) => {
  const user = await User.findById(id);
  if (!user) throw new AppError("User not found", 404);
  if (user.role === "admin") {
    throw new AppError("Admin accounts cannot be promoted to seller", 400);
  }
  if (user.isBanned) {
    throw new AppError("Banned accounts cannot be promoted", 400);
  }

  user.role = "seller";
  user.sellerStatus = "approved";
  await user.save();

  // Keep the approval workflow auditable for promoted users too.
  await SellerApplication.findOneAndUpdate(
    { userId: user._id },
    {
      $set: {
        status: "approved",
        reviewedBy: new Types.ObjectId(actorId),
        reviewedAt: new Date(),
      },
      $setOnInsert: {
        businessName: user.businessName || user.name,
        businessDescription: "Promoted to seller by an administrator.",
        nidOrDocument: "Promoted by admin",
      },
    },
    { upsert: true, new: true, sort: { createdAt: -1 } }
  );

  void sendNotification({
    userId: user._id.toString(),
    type: "seller_application",
    title: "You are now a seller",
    body: "An administrator promoted your account to seller. You can publish listings.",
    entityId: user._id,
  }).catch(() => undefined);

  return user.toObject();
};

export const adminVerifyUser = async (id: string) => {
  const user = await User.findById(id);
  if (!user) throw new AppError("User not found", 404);
  user.emailVerified = true;
  await user.save();

  void sendNotification({
    userId: user._id.toString(),
    type: "system",
    title: "Account verified",
    body: "Your account has been verified by an administrator.",
    entityId: user._id,
  }).catch(() => undefined);

  return user.toObject();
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
