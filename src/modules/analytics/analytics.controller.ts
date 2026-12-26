import { Request, Response } from "express";
import { Model } from "mongoose";
import { sendSuccess } from "../../utils/apiResponse";
import { Order } from "../orders/order.model";
import { User } from "../users/user.model";
import { Listing } from "../listings/listing.model";
import { Review } from "../reviews/review.model";
import { SellerApplication } from "../sellerApplications/sellerApp.model";

// Buckets documents by month for dashboard trend charts.
const monthlyCounts = (model: Model<any>, match: Record<string, unknown> = {}) =>
  model.aggregate([
    ...(Object.keys(match).length > 0 ? [{ $match: match }] : []),
    {
      $group: {
        _id: {
          $dateToString: { format: "%Y-%m", date: "$createdAt" },
        },
        count: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
    { $limit: 24 },
  ]);

export const adminOverview = async (_req: Request, res: Response) => {
  const [
    usersByRole,
    sellersByStatus,
    listingByStatus,
    orderByStatus,
    revenueAgg,
    topSellers,
    recentOrders,
    monthlyListings,
    monthlyOrders,
    topCategories,
    sellerApplications,
    sellerAppTrend,
  ] = await Promise.all([
    User.aggregate([{ $group: { _id: "$role", count: { $sum: 1 } } }]),
    User.aggregate([
      { $match: { role: "seller" } },
      { $group: { _id: "$sellerStatus", count: { $sum: 1 } } },
    ]),
    Listing.aggregate([
      { $match: { isDeleted: { $ne: true } } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    Order.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    Order.aggregate([
      { $match: { paymentStatus: "paid" } },
      { $group: { _id: null, totalRevenue: { $sum: "$amount" }, paidOrders: { $sum: 1 } } },
    ]),
    Order.aggregate([
      { $match: { paymentStatus: "paid" } },
      {
        $group: {
          _id: "$sellerId",
          revenue: { $sum: "$amount" },
          orders: { $sum: 1 },
        },
      },
      { $sort: { revenue: -1 } },
      { $limit: 5 },
      {
        $lookup: {
          from: "users",
          localField: "_id",
          foreignField: "_id",
          as: "seller",
        },
      },
      { $unwind: { path: "$seller", preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 0,
          sellerId: "$_id",
          name: "$seller.name",
          businessName: "$seller.businessName",
          revenue: 1,
          orders: 1,
        },
      },
    ]),
    Order.find()
      .sort({ createdAt: -1 })
      .limit(5)
      .select("amount status paymentStatus createdAt")
      .lean(),
    monthlyCounts(Listing, { isDeleted: { $ne: true } }),
    monthlyCounts(Order),
    Listing.aggregate([
      { $match: { isDeleted: { $ne: true } } },
      { $group: { _id: "$categoryId", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 8 },
      {
        $lookup: {
          from: "categories",
          localField: "_id",
          foreignField: "_id",
          as: "category",
        },
      },
      { $unwind: { path: "$category", preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 0,
          categoryId: "$_id",
          name: "$category.name",
          count: 1,
        },
      },
    ]),
    SellerApplication.aggregate([
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    monthlyCounts(SellerApplication),
  ]);

  const toMap = (rows: any[]) =>
    rows.reduce((acc, r) => {
      acc[r._id ?? "unknown"] = r.count;
      return acc;
    }, {} as Record<string, number>);

  return sendSuccess(
    res,
    {
      users: toMap(usersByRole),
      sellers: toMap(sellersByStatus),
      listings: toMap(listingByStatus),
      orders: toMap(orderByStatus),
      revenue: {
        totalRevenue: revenueAgg[0]?.totalRevenue ?? 0,
        paidOrders: revenueAgg[0]?.paidOrders ?? 0,
      },
      sellerApplications: toMap(sellerApplications),
      topSellers,
      topCategories,
      recentOrders,
      monthlyListingTrend: monthlyListings,
      monthlyOrderTrend: monthlyOrders,
      monthlySellerApplicationTrend: sellerAppTrend,
    },
    "Admin overview retrieved"
  );
};

export const sellerOverview = async (req: Request, res: Response) => {
  const sellerId = req.user!._id;

  const [
    listingByStatus,
    orderByStatus,
    revenueAgg,
    reviewAgg,
    monthlyRevenue,
  ] = await Promise.all([
    Listing.aggregate([
      { $match: { sellerId, isDeleted: { $ne: true } } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    Order.aggregate([
      { $match: { sellerId } },
      { $group: { _id: "$status", count: { $sum: 1 }, amount: { $sum: "$amount" } } },
    ]),
    Order.aggregate([
      { $match: { sellerId, paymentStatus: "paid" } },
      { $group: { _id: null, totalRevenue: { $sum: "$amount" }, paidOrders: { $sum: 1 } } },
    ]),
    Review.aggregate([
      { $match: { sellerId } },
      { $group: { _id: null, averageRating: { $avg: "$rating" }, reviews: { $sum: 1 } } },
    ]),
    Order.aggregate([
      { $match: { sellerId, paymentStatus: "paid" } },
      {
        $group: {
          _id: {
            $dateToString: { format: "%Y-%m", date: "$createdAt" },
          },
          revenue: { $sum: "$amount" },
          orders: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
      { $limit: 24 },
    ]),
  ]);

  const toCountMap = (rows: any[]) =>
    rows.reduce((acc, r) => {
      acc[r._id ?? "unknown"] = r.count;
      return acc;
    }, {} as Record<string, number>);

  return sendSuccess(
    res,
    {
      listings: toCountMap(listingByStatus),
      orders: toCountMap(orderByStatus),
      revenue: {
        totalRevenue: revenueAgg[0]?.totalRevenue ?? 0,
        paidOrders: revenueAgg[0]?.paidOrders ?? 0,
      },
      reviews: {
        averageRating: reviewAgg[0]?.averageRating
          ? Number(reviewAgg[0].averageRating.toFixed(2))
          : 0,
        count: reviewAgg[0]?.reviews ?? 0,
      },
      monthlyRevenue,
    },
    "Seller overview retrieved"
  );
};

export const userOverview = async (req: Request, res: Response) => {
  const userId = req.user!._id;

  const [orderAgg, recentOrders, recentReviews, user] = await Promise.all([
    Order.aggregate([
      { $match: { buyerId: userId } },
      {
        $group: {
          _id: null,
          totalOrders: { $sum: 1 },
          totalSpent: {
            $sum: {
              $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$amount", 0],
            },
          },
        },
      },
    ]),
    Order.find({ buyerId: userId })
      .sort({ createdAt: -1 })
      .limit(5)
      .populate("listingId", "title price images")
      .lean(),
    Review.find({ reviewerId: userId })
      .sort({ createdAt: -1 })
      .limit(5)
      .populate("listingId", "title")
      .lean(),
    User.findById(userId).select("wishlist").lean(),
  ]);

  return sendSuccess(
    res,
    {
      totalOrders: orderAgg[0]?.totalOrders ?? 0,
      totalSpent: orderAgg[0]?.totalSpent ?? 0,
      wishlistCount: user?.wishlist?.length ?? 0,
      recentOrders,
      recentReviews,
    },
    "User overview retrieved"
  );
};
