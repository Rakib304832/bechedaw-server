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
      { $set: { status: "active" } }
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

const SELLER_TRANSITIONS: Record<string, string[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["shipped", "cancelled"],
  shipped: ["delivered"],
};

export const updateOrderStatus = async (
  id: string,
  actor: Actor,
  body: OrderStatusUpdateBody
) => {
  const order = await Order.findById(id);
  if (!order) throw new AppError("Order not found", 404);

  const isSeller = actor.role === "seller" && order.sellerId.toString() === actor.id;
  const isBuyer = actor.role === "user" && order.buyerId.toString() === actor.id;
  const isAdmin = actor.role === "admin";
  if (!isSeller && !isBuyer && !isAdmin) {
    throw new AppError("You are not allowed to update this order", 403);
  }

  // Buyers can only mark an order as delivered after it was shipped/confirmed.
  if (isBuyer && !isAdmin) {
    const allowedBuyer = ["confirmed", "shipped"];
    if (body.status !== "delivered" || !allowedBuyer.includes(order.status)) {
      throw new AppError("Buyers can only mark shipped orders as delivered", 400);
    }
  }

  if (isSeller && !isAdmin) {
    const allowed = SELLER_TRANSITIONS[order.status] ?? [];
    if (!allowed.includes(body.status)) {
      throw new AppError(
        `Seller cannot change order status from '${order.status}' to '${body.status}'`,
        400
      );
    }
  }

  // If cancelled/refunded before delivery, release the listing back to active.
  if (
    ["cancelled", "refunded"].includes(body.status) &&
    ["pending", "confirmed", "shipped"].includes(order.status)
  ) {
    await Listing.updateOne({ _id: order.listingId }, { status: "active" });
  }

  const previousStatus = order.status;
  order.status = body.status as any;
  if (body.status === "refunded") order.paymentStatus = "refunded";
  await order.save();

  void sendNotification({
    userId: order.buyerId.toString(),
    type: "order",
    title: `Order ${body.status}`,
    body: `Order status changed from ${previousStatus} to ${body.status}.`,
    entityId: order._id,
  }).catch(() => undefined);

  return order;
};
