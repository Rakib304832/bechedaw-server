import { Request, Response } from "express";
import { sendSuccess } from "../../utils/apiResponse";
import { Order } from "../orders/order.model";
import { User } from "../users/user.model";
import { Listing } from "../listings/listing.model";
import { Review } from "../reviews/review.model";

export const adminOverview = async (_req: Request, res: Response) => {
  const [
    usersByRole,
    listingByStatus,
    orderByStatus,
    revenueAgg,
    topSellers,
    recentOrders,
  ] = await Promise.all([
    User.aggregate([{ $group: { _id: "$role", count: { $sum: 1 } } }]),
    Listing.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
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
      listings: toMap(listingByStatus),
      orders: toMap(orderByStatus),
      revenue: {
        totalRevenue: revenueAgg[0]?.totalRevenue ?? 0,
        paidOrders: revenueAgg[0]?.paidOrders ?? 0,
      },
      topSellers,
      recentOrders,
    },
    "Admin overview retrieved"
  );
};

export const sellerOverview = async (req: Request, res: Response) => {
  const sellerId = req.user!._id;

  const [listingByStatus, orderByStatus, revenueAgg, reviewAgg] = await Promise.all([
    Listing.aggregate([
      { $match: { sellerId } },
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
    },
    "Seller overview retrieved"
  );
};
