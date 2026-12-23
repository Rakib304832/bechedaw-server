import { Types } from "mongoose";
import { AppError } from "../../utils/appError";
import { buildPaginationMeta, parsePagination } from "../../utils/pagination";
import { Notification, NotificationType } from "./notification.model";
import { NotificationListQuery } from "./notification.validator";

export const sendNotification = async (input: {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  entityId?: Types.ObjectId | string;
}) => {
  if (!Types.ObjectId.isValid(input.userId)) return null;
  return Notification.create({
    userId: new Types.ObjectId(input.userId),
    type: input.type,
    title: input.title,
    body: input.body,
    entityId: input.entityId ? new Types.ObjectId(input.entityId) : undefined,
  });
};

export const listNotifications = async (
  userId: string,
  query: NotificationListQuery
) => {
  const userObjectId = new Types.ObjectId(userId);
  const filter: Record<string, unknown> = { userId: userObjectId };
  if (query.isRead) filter.isRead = query.isRead === "true";

  const pg = parsePagination(query.page, query.limit);
  const [items, total, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(pg.skip).limit(pg.limit).lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ userId: userObjectId, isRead: false }),
  ]);

  return {
    items,
    unreadCount,
    pagination: buildPaginationMeta(total, pg),
  };
};

export const markNotificationRead = async (id: string, userId: string) => {
  const notification = await Notification.findOneAndUpdate(
    { _id: id, userId: new Types.ObjectId(userId) },
    { isRead: true, readAt: new Date() },
    { new: true }
  ).lean();
  if (!notification) throw new AppError("Notification not found", 404);
  return notification;
};

export const markAllNotificationsRead = async (userId: string) => {
  const result = await Notification.updateMany(
    { userId: new Types.ObjectId(userId), isRead: false },
    { isRead: true, readAt: new Date() }
  );
  return { modifiedCount: result.modifiedCount };
};
