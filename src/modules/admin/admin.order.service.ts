import { AppError } from "../../utils/appError";
import { Order, OrderStatus } from "../orders/order.model";
import { Payment } from "../payments/payment.model";
import { Review } from "../reviews/review.model";

const validTransitions: Record<OrderStatus, OrderStatus[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["shipped", "cancelled", "refunded"],
  shipped: ["delivered", "cancelled", "refunded"],
  delivered: ["refunded"],
  cancelled: [],
  refunded: [],
};

export const adminOrderService = {
  async listOrders() {
    return Order.find()
      .populate("buyerId", "name email")
      .populate("sellerId", "name email")
      .populate("listingId", "title price")
      .sort({ createdAt: -1 })
      .lean();
  },

  async updateOrderStatus(orderId: string, status: OrderStatus) {
    const order = await Order.findById(orderId);
    if (!order) throw new AppError("Order not found", 404);

    const allowed = validTransitions[order.status] || [];
    if (!allowed.includes(status)) {
      throw new AppError(
        `Invalid status transition from ${order.status} to ${status}`,
        400
      );
    }

    order.status = status;
    if (status === "refunded") {
      order.paymentStatus = "refunded";
    }
    await order.save();
    return order.toObject();
  },

  async refundOrder(orderId: string) {
    const order = await Order.findById(orderId);
    if (!order) throw new AppError("Order not found", 404);

    order.status = "refunded";
    order.paymentStatus = "refunded";
    await order.save();

    await Payment.updateMany(
      { orderId: order._id, status: "paid" },
      { $set: { status: "refunded" } }
    );

    return order.toObject();
  },

  async listReviews() {
    return Review.find()
      .populate("reviewerId", "name email")
      .populate("sellerId", "name email")
      .populate("listingId", "title")
      .populate("orderId", "amount status")
      .sort({ createdAt: -1 })
      .lean();
  },
};
