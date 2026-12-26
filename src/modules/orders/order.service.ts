import { Types } from "mongoose";
import { AppError } from "../../utils/appError";
import {
  buildPaginationMeta,
  escapeRegex,
  parsePagination,
} from "../../utils/pagination";
import { Listing } from "../listings/listing.model";
import { User } from "../users/user.model";
import { sendNotification } from "../notifications/notification.service";
import { Order } from "./order.model";
import {
  OrderCreateBody,
  OrderListQuery,
  OrderStatusUpdateBody,
} from "./order.validator";

type Actor = { id: string; role: "admin" | "seller" | "user" };

const canViewOrder = (actor: Actor, order: { buyerId: unknown; sellerId: unknown }) => {
  if (actor.role === "admin") return true;
  const buyer = String((order.buyerId as any)?._id ?? order.buyerId);
  const seller = String((order.sellerId as any)?._id ?? order.sellerId);
  return actor.id === buyer || actor.id === seller;
};

export const createOrder = async (buyerId: string, body: OrderCreateBody) => {
  // Atomically reserve the listing first to prevent double-orders/races.
  const listing = await Listing.findOneAndUpdate(
    {
      _id: body.listingId,
      isDeleted: { $ne: true },
      status: { $in: ["approved", "active"] },
      sellerId: { $ne: new Types.ObjectId(buyerId) },
    },
    { $set: { status: "sold" } },
    { new: true }
  );

  if (!listing) {
    const existing = await Listing.findById(body.listingId).select("sellerId status isDeleted").lean();
    if (!existing || existing.isDeleted) throw new AppError("Listing not found", 404);
    if (existing.sellerId.toString() === buyerId) {
      throw new AppError("You cannot order your own listing", 400);
    }
    throw new AppError("Listing is not available for purchase", 400);
  }

  let order;
  try {
    order = await Order.create({
      buyerId: new Types.ObjectId(buyerId),
      sellerId: listing.sellerId,
      listingId: listing._id,
      amount: listing.price,
      status: "pending",
      paymentStatus: "unpaid",
      shippingAddress: body.shippingAddress,
    });
  } catch (error) {
    // Restore the listing if order creation fails after reservation.
    await Listing.updateOne(
      { _id: listing._id, status: "sold" },
      { $set: { status: "approved" } }
    ).catch(() => undefined);
    throw error;
  }

  void sendNotification({
    userId: listing.sellerId.toString(),
    type: "order",
    title: "New order received",
    body: `${listing.title} was ordered for ${order.amount} BDT.`,
    entityId: order._id,
  }).catch(() => undefined);
  void sendNotification({
    userId: buyerId,
    type: "order",
    title: "Order placed",
    body: `Your order for ${listing.title} was placed. Complete payment to confirm it.`,
    entityId: order._id,
  }).catch(() => undefined);

  return order;
};

export const listMyOrders = async (buyerId: string, query: OrderListQuery) => {
  const filter: Record<string, unknown> = {
    buyerId: new Types.ObjectId(buyerId),
  };
  if (query.status) filter.status = query.status;
  if (query.paymentStatus) filter.paymentStatus = query.paymentStatus;

  const pg = parsePagination(query.page, query.limit);
  const [items, total] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1 })
      .skip(pg.skip)
      .limit(pg.limit)
      .populate("listingId", "title price images")
      .populate("sellerId", "name businessName")
      .lean(),
    Order.countDocuments(filter),
  ]);

  return { items, pagination: buildPaginationMeta(total, pg) };
};

export const listSellerOrders = async (
  sellerId: string,
  query: OrderListQuery
) => {
  const filter: Record<string, unknown> = {
    sellerId: new Types.ObjectId(sellerId),
  };
  if (query.status) filter.status = query.status;
  if (query.paymentStatus) filter.paymentStatus = query.paymentStatus;

  const pg = parsePagination(query.page, query.limit);
  const [items, total] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1 })
      .skip(pg.skip)
      .limit(pg.limit)
      .populate("listingId", "title price images")
      .populate("buyerId", "name email phone")
      .lean(),
    Order.countDocuments(filter),
  ]);

  return { items, pagination: buildPaginationMeta(total, pg) };
};

export const listAllOrders = async (query: OrderListQuery) => {
  const filter: Record<string, unknown> = {};
  if (query.status) filter.status = query.status;
  if (query.paymentStatus) filter.paymentStatus = query.paymentStatus;

  if (query.dateFrom || query.dateTo) {
    filter.createdAt = {
      ...(query.dateFrom ? { $gte: query.dateFrom } : {}),
      ...(query.dateTo ? { $lte: query.dateTo } : {}),
    };
  }

  if (query.search) {
    const or: Record<string, unknown>[] = [];
    if (/^[a-f\d]{24}$/i.test(query.search)) {
      or.push({ _id: new Types.ObjectId(query.search) });
    }
    const rx = new RegExp(escapeRegex(query.search), "i");
    const matchingUsers = await User.find({ $or: [{ name: rx }, { email: rx }] })
      .select("_id")
      .limit(50)
      .lean();
    const userIds = matchingUsers.map((u) => u._id);
    if (userIds.length > 0) {
      or.push({ buyerId: { $in: userIds } }, { sellerId: { $in: userIds } });
    }
    if (or.length > 0) filter.$or = or;
  }

  const pg = parsePagination(query.page, query.limit);
  const [items, total] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1 })
      .skip(pg.skip)
      .limit(pg.limit)
      .populate("listingId", "title price")
      .populate("buyerId", "name email")
      .populate("sellerId", "name businessName")
      .lean(),
    Order.countDocuments(filter),
  ]);

  return { items, pagination: buildPaginationMeta(total, pg) };
};

export const getOrderById = async (id: string, actor: Actor) => {
  const order = await Order.findById(id)
    .populate("listingId", "title price images location")
    .populate("buyerId", "name email phone")
    .populate("sellerId", "name businessName")
    .lean();
  if (!order) throw new AppError("Order not found", 404);
  if (!canViewOrder(actor, order)) {
    throw new AppError("You are not allowed to view this order", 403);
  }
  return order;
};

export const updateOrderStatus = async (
  id: string,
  actor: Actor,
  body: OrderStatusUpdateBody
) => {
  const order = await Order.findById(id);
  if (!order) throw new AppError("Order not found", 404);

  const isOrderSeller = order.sellerId.toString() === actor.id;
  const isOrderBuyer = order.buyerId.toString() === actor.id;
  const isAdmin = actor.role === "admin";
  if (!isOrderSeller && !isOrderBuyer && !isAdmin) {
    throw new AppError("You are not allowed to update this order", 403);
  }

  const next = body.status;

  // Contract: pending -> confirmed happens ONLY after server-side payment verification.
  if (next === "confirmed" || next === "pending") {
    throw new AppError("Order status cannot be set manually to this value", 400);
  }

  // Contract: paid orders cannot be cancelled by PATCH. Only admin refund.
  if (next === "cancelled") {
    if (order.paymentStatus === "paid") {
      throw new AppError("Paid orders cannot be cancelled. Request an admin refund.", 400);
    }
    if (!(order.status === "pending" && order.paymentStatus === "unpaid")) {
      throw new AppError("Only unpaid pending orders can be cancelled", 400);
    }
    // unpaid pending -> cancelled: order's buyer, order's seller, or admin.
    // (already authorized above)
  } else if (next === "shipped") {
    // confirmed -> shipped: order's seller.
    if (!isOrderSeller && !isAdmin) {
      throw new AppError("Only the order seller can mark an order as shipped", 403);
    }
    if (order.status !== "confirmed") {
      throw new AppError("Only confirmed orders can be marked as shipped", 400);
    }
  } else if (next === "delivered") {
    // shipped -> delivered: order's buyer or seller.
    if (!isOrderBuyer && !isOrderSeller && !isAdmin) {
      throw new AppError("Only the buyer or seller of this order can mark it delivered", 403);
    }
    if (order.status !== "shipped") {
      throw new AppError("Only shipped orders can be marked as delivered", 400);
    }
  } else if (next === "refunded") {
    // Refunded is handled by the admin refund endpoint; block manual PATCH.
    throw new AppError("Refunds must be processed through the refund endpoint", 400);
  } else {
    throw new AppError("Unsupported order status transition", 400);
  }

  // If cancelled/refunded before delivery, release the listing back to approved.
  if (
    ["cancelled", "refunded"].includes(next) &&
    ["pending", "confirmed", "shipped"].includes(order.status)
  ) {
    await Listing.updateOne({ _id: order.listingId, status: "sold" }, { status: "approved" });
  }

  const previousStatus = order.status;
  order.status = next as any;
  await order.save();

  const title = `Order ${next}`;
  const bodyText = `Order status changed from ${previousStatus} to ${next}.`;
  void sendNotification({
    userId: order.buyerId.toString(),
    type: "order",
    title,
    body: bodyText,
    entityId: order._id,
  }).catch(() => undefined);
  if (order.sellerId.toString() !== order.buyerId.toString()) {
    void sendNotification({
      userId: order.sellerId.toString(),
      type: "order",
      title,
      body: bodyText,
      entityId: order._id,
    }).catch(() => undefined);
  }

  return order;
};
