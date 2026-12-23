import { Request, Response } from "express";
import { sendSuccess } from "../../utils/apiResponse";
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "./notification.service";
import { NotificationListQuery } from "./notification.validator";

export const list = async (req: Request, res: Response) => {
  const result = await listNotifications(
    req.user!._id.toString(),
    req.query as unknown as NotificationListQuery
  );
  return sendSuccess(res, result, "Notifications retrieved");
};

export const markRead = async (req: Request, res: Response) => {
  const notification = await markNotificationRead(
    req.params.id as string,
    req.user!._id.toString()
  );
  return sendSuccess(res, notification, "Notification marked as read");
};

export const markAllRead = async (req: Request, res: Response) => {
  const result = await markAllNotificationsRead(req.user!._id.toString());
  return sendSuccess(res, result, "All notifications marked as read");
};
