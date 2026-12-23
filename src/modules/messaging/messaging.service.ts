import { Types } from "mongoose";
import { AppError } from "../../utils/appError";
import { sendNotification } from "../notifications/notification.service";
import { Listing } from "../listings/listing.model";
import { User } from "../users/user.model";
import { Conversation } from "./conversation.model";
import { Message } from "./message.model";
import {
  ConversationListQuery,
  MessageListQuery,
  SendMessageBody,
  StartConversationBody,
} from "./messaging.validator";

const participantIds = (conversation: { buyerId: Types.ObjectId; sellerId: Types.ObjectId }) => ({
  buyerId: conversation.buyerId.toString(),
  sellerId: conversation.sellerId.toString(),
});

export const startConversation = async (
  buyerId: string,
  body: StartConversationBody
) => {
  const listing = await Listing.findById(body.listingId).lean();
  if (!listing) throw new AppError("Listing not found", 404);
  const sellerId = listing.sellerId.toString();
  if (sellerId === buyerId) {
    throw new AppError("You cannot message yourself about your own listing", 400);
  }

  const buyerObjectId = new Types.ObjectId(buyerId);
  let conversation = await Conversation.findOne({
    listingId: listing._id,
    buyerId: buyerObjectId,
    sellerId: listing.sellerId,
  });

  if (!conversation) {
    try {
      conversation = await Conversation.create({
        listingId: listing._id,
        buyerId: buyerObjectId,
        sellerId: listing.sellerId,
      });
    } catch (err: any) {
      if (err?.code === 11000) {
        conversation = await Conversation.findOne({
          listingId: listing._id,
          buyerId: buyerObjectId,
          sellerId: listing.sellerId,
        });
      } else throw err;
    }
  }

  return conversation;
};

export const listConversations = async (
  userId: string,
  query: ConversationListQuery
) => {
  const userObjectId = new Types.ObjectId(userId);
  const filter = {
    $or: [{ buyerId: userObjectId }, { sellerId: userObjectId }],
  };

  const conversations = await Conversation.find(filter)
    .sort({ lastMessageAt: -1 })
    .lean();

  const page = query.page;
  const limit = query.limit;
  const total = conversations.length;
  const slice = conversations.slice((page - 1) * limit, page * limit);

  const enriched = await Promise.all(
    slice.map(async (c: any) => {
      const otherPartyId = c.buyerId.toString() === userId ? c.sellerId : c.buyerId;
      const [lastMessage, unreadCount, listing, otherParty] = await Promise.all([
        Message.findOne({ conversationId: c._id }).sort({ createdAt: -1 }).lean(),
        Message.countDocuments({ conversationId: c._id, recipientId: userObjectId, isRead: false }),
        Listing.findById(c.listingId).select("title price images status").lean(),
        Types.ObjectId.isValid(otherPartyId.toString())
          ? User.findById(otherPartyId).select("name businessName avatar").lean()
          : Promise.resolve(null),
      ]);

      return {
        ...c,
        listing,
        otherParty,
        lastMessage,
        unreadCount,
      };
    })
  );

  return {
    items: enriched,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      hasNext: page * limit < total,
      hasPrev: page > 1,
    },
  };
};

const assertParticipant = (
  conversation: { buyerId: Types.ObjectId; sellerId: Types.ObjectId },
  userId: string
) => {
  const { buyerId, sellerId } = participantIds(conversation);
  if (buyerId !== userId && sellerId !== userId) {
    throw new AppError("You are not a participant in this conversation", 403);
  }
};

export const sendMessage = async (
  conversationId: string,
  senderId: string,
  body: SendMessageBody
) => {
  const conversation = await Conversation.findById(conversationId);
  if (!conversation) throw new AppError("Conversation not found", 404);
  assertParticipant(conversation, senderId);

  const { buyerId, sellerId } = participantIds(conversation);
  const recipientId = senderId === buyerId ? sellerId : buyerId;

  const message = await Message.create({
    conversationId: conversation._id,
    senderId: new Types.ObjectId(senderId),
    recipientId: new Types.ObjectId(recipientId),
    body: body.body,
  });

  conversation.lastMessageAt = message.createdAt;
  await conversation.save();

  // Fire-and-forget notification: never fail message delivery due to notification issues.
  void sendNotification({
    userId: recipientId,
    type: "message",
    title: "New message",
    body: body.body.slice(0, 160),
    entityId: conversation._id,
  }).catch(() => undefined);

  return message;
};

export const listMessages = async (
  conversationId: string,
  userId: string,
  query: MessageListQuery
) => {
  const conversation = await Conversation.findById(conversationId).lean();
  if (!conversation) throw new AppError("Conversation not found", 404);
  assertParticipant(conversation, userId);

  const page = query.page;
  const limit = query.limit;
  const filter = { conversationId: new Types.ObjectId(conversationId) };
  const [items, total] = await Promise.all([
    Message.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate("senderId", "name avatar")
      .lean(),
    Message.countDocuments(filter),
  ]);

  return {
    items: items.reverse(),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      hasNext: page * limit < total,
      hasPrev: page > 1,
    },
  };
};

export const markConversationRead = async (conversationId: string, userId: string) => {
  const conversation = await Conversation.findById(conversationId).lean();
  if (!conversation) throw new AppError("Conversation not found", 404);
  assertParticipant(conversation, userId);

  const result = await Message.updateMany(
    {
      conversationId: conversation._id,
      recipientId: new Types.ObjectId(userId),
      isRead: false,
    },
    { isRead: true, readAt: new Date() }
  );

  return { modifiedCount: result.modifiedCount };
};
