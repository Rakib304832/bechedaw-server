import { Request, Response } from "express";
import { AppError } from "../../utils/appError";
import { sendError, sendSuccess } from "../../utils/apiResponse";
import { OrderStatus } from "../orders/order.model";
import { adminOrderService } from "./admin.order.service";

const isOrderStatus = (v: unknown): v is OrderStatus =>
  typeof v === "string" &&
  ["pending", "confirmed", "shipped", "delivered", "cancelled", "refunded"].includes(v);

export const adminOrderController = {
  listOrders: async (_req: Request, res: Response) => {
    try {
      const orders = await adminOrderService.listOrders();
      return sendSuccess(res, orders, "Orders retrieved");
    } catch (error) {
      console.error("List orders failed:", error);
      return sendError(res, "Failed to retrieve orders", 500);
    }
  },

  updateOrderStatus: async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id || "");
      const { status } = req.body as { status?: unknown };

      if (!id) throw new AppError("Order ID is required", 400);
      if (!isOrderStatus(status)) throw new AppError("Valid order status is required", 400);

      const result = await adminOrderService.updateOrderStatus(id, status);
      return sendSuccess(res, result, "Order status updated");
    } catch (error) {
      if (error instanceof AppError) return sendError(res, error.message, error.statusCode);
      console.error("Update order status failed:", error);
      return sendError(res, "Failed to update order status", 500);
    }
  },

  refundOrder: async (req: Request, res: Response) => {
    try {
      const body = req.body as { orderId?: string };
      const orderId = body.orderId || String(req.params.id || "");
      if (!orderId) throw new AppError("orderId is required", 400);

      const result = await adminOrderService.refundOrder(orderId);
      return sendSuccess(res, result, "Order refunded");
    } catch (error) {
      if (error instanceof AppError) return sendError(res, error.message, error.statusCode);
      console.error("Refund order failed:", error);
      return sendError(res, "Failed to refund order", 500);
    }
  },

  listReviews: async (_req: Request, res: Response) => {
    try {
      const reviews = await adminOrderService.listReviews();
      return sendSuccess(res, reviews, "Reviews retrieved");
    } catch (error) {
      console.error("List reviews failed:", error);
      return sendError(res, "Failed to retrieve reviews", 500);
    }
  },
};
