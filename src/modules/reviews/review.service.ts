import { Types } from "mongoose";
import { AppError } from "../../utils/appError";
import {
  buildPaginationMeta,
  escapeRegex,
  parsePagination,
} from "../../utils/pagination";
import { Order } from "../orders/order.model";
import { sendNotification } from "../notifications/notification.service";
import { Review } from "./review.model";
import {
  ReviewAdminQuery,
  ReviewCreateBody,
  ReviewListQuery,
  ReviewRecentQuery,
} from "./review.validator";

export const createReview = async (reviewerId: string, body: ReviewCreateBody) => {
  const order = await Order.findById(body.orderId);
  if (!order) throw new AppError("Order not found", 404);
  if (order.buyerId.toString() !== reviewerId) {
    throw new AppError("You can only review your own order", 403);
  }
  if (order.status !== "delivered" || order.paymentStatus !== "paid") {
    throw new AppError("You can only review a paid, delivered order", 400);
  }

  const existing = await Review.findOne({ orderId: order._id }).lean();
  if (existing) {
    throw new AppError("This order has already been reviewed", 409);
  }

  try {
    const review = await Review.create({
      orderId: order._id,
      reviewerId: new Types.ObjectId(reviewerId),
      sellerId: order.sellerId,
      listingId: order.listingId,
      rating: body.rating,
      comment: body.comment,
    });

    void sendNotification({
      userId: order.sellerId.toString(),
      type: "review",
      title: `New ${body.rating}-star review`,
      body: body.comment ? body.comment.slice(0, 160) : "A buyer left a rating on your order.",
      entityId: review._id,
    }).catch(() => undefined);

    return review;
  } catch (err: any) {
    // Guard against race: unique index on orderId
    if (err?.code === 11000) {
      throw new AppError("This order has already been reviewed", 409);
    }
    throw err;
  }
};

const listReviews = async (
  filter: Record<string, unknown>,
  query: ReviewListQuery
) => {
  const pg = parsePagination(query.page, query.limit);
  const [items, total, stats] = await Promise.all([
    Review.find(filter)
      .sort({ createdAt: -1 })
      .skip(pg.skip)
      .limit(pg.limit)
      .populate("reviewerId", "name avatar")
      .populate("listingId", "title")
      .lean(),
    Review.countDocuments(filter),
    Review.aggregate([
      { $match: filter },
      {
        $group: {
          _id: null,
          averageRating: { $avg: "$rating" },
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const summary = stats[0]
    ? { averageRating: Number(stats[0].averageRating.toFixed(2)), count: stats[0].count }
    : { averageRating: 0, count: 0 };

  return { items, summary, pagination: buildPaginationMeta(total, pg) };
};

export const listSellerReviews = async (sellerId: string, query: ReviewListQuery) => {
  return listReviews({ sellerId: new Types.ObjectId(sellerId) }, query);
};

export const listListingReviews = async (listingId: string, query: ReviewListQuery) => {
  return listReviews({ listingId: new Types.ObjectId(listingId) }, query);
};

export const listMyReviews = async (reviewerId: string, query: ReviewListQuery) => {
  return listReviews({ reviewerId: new Types.ObjectId(reviewerId) }, query);
};

export const listAllReviews = async (query: ReviewAdminQuery) => {
  const filter: Record<string, unknown> = {};
  if (query.rating) filter.rating = query.rating;
  if (query.sellerId) filter.sellerId = new Types.ObjectId(query.sellerId);
  if (query.listingId) filter.listingId = new Types.ObjectId(query.listingId);
  if (query.search) {
    filter.comment = new RegExp(escapeRegex(query.search), "i");
  }

  const pg = parsePagination(query.page, query.limit);
  const [items, total] = await Promise.all([
    Review.find(filter)
      .sort({ createdAt: -1 })
      .skip(pg.skip)
      .limit(pg.limit)
      .populate("reviewerId", "name email avatar")
      .populate("sellerId", "name businessName")
      .populate("listingId", "title")
      .populate("orderId", "amount status")
      .lean(),
    Review.countDocuments(filter),
  ]);

  return { items, pagination: buildPaginationMeta(total, pg) };
};

export const deleteReview = async (id: string) => {
  const review = await Review.findByIdAndDelete(id).lean();
  if (!review) throw new AppError("Review not found", 404);
  return review;
};

export const listRecentReviews = async (query: ReviewRecentQuery) => {
  const pg = parsePagination(1, query.limit);
  const [items, total] = await Promise.all([
  Review.find()
  .sort({ createdAt: -1 })
  .skip(pg.skip)
  .limit(pg.limit)
  .populate("reviewerId", "name")
  .populate("listingId", "title")
  .lean(),
  Review.countDocuments(),
  ]);

  return {
  items,
  pagination: buildPaginationMeta(total, pg),
  };
};

export const getReviewById = async (id: string) => {
  const review = await Review.findById(id)
    .populate("reviewerId", "name avatar")
    .populate("listingId", "title")
    .populate("sellerId", "name businessName")
    .lean();
  if (!review) throw new AppError("Review not found", 404);
  return review;
};
