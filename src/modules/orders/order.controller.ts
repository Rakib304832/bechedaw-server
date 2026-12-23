import { Request, Response } from "express";
import { sendSuccess } from "../../utils/apiResponse";
import {
  createOrder,
  getOrderById,
  listAllOrders,
  listMyOrders,
  listSellerOrders,
  updateOrderStatus,
} from "./order.service";
import {
  OrderCreateBody,
  OrderListQuery,
  OrderStatusUpdateBody,
} from "./order.validator";

const actor = (req: Request) => ({
  id: req.user!._id.toString(),
  role: req.user!.role as "admin" | "seller" | "user",
});

export const create = async (req: Request, res: Response) => {
  const order = await createOrder(
    req.user!._id.toString(),
    req.body as OrderCreateBody
  );
  return sendSuccess(res, order, "Order created", 201);
};

export const myOrders = async (req: Request, res: Response) => {
  const result = await listMyOrders(
    req.user!._id.toString(),
    req.query as unknown as OrderListQuery
  );
  return sendSuccess(res, result, "Your orders retrieved");
};

export const sellerOrders = async (req: Request, res: Response) => {
  const result = await listSellerOrders(
    req.user!._id.toString(),
    req.query as unknown as OrderListQuery
  );
  return sendSuccess(res, result, "Seller orders retrieved");
};

export const adminOrders = async (req: Request, res: Response) => {
  const result = await listAllOrders(req.query as unknown as OrderListQuery);
  return sendSuccess(res, result, "Orders retrieved");
};

export const getById = async (req: Request, res: Response) => {
  const order = await getOrderById(req.params.id as string, actor(req));
  return sendSuccess(res, order, "Order retrieved");
};

export const updateStatus = async (req: Request, res: Response) => {
  const order = await updateOrderStatus(
    req.params.id as string,
    actor(req),
    req.body as OrderStatusUpdateBody
  );
  return sendSuccess(res, order, "Order status updated");
};
