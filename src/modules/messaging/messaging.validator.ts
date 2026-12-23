import { z } from "zod";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid ObjectId");

export const startConversationSchema = z.object({
  listingId: objectId,
});

export const sendMessageSchema = z.object({
  body: z.string().trim().min(1).max(4000),
});

export const conversationIdParamSchema = z.object({ id: objectId });

export const conversationListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const messageListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

export type StartConversationBody = z.infer<typeof startConversationSchema>;
export type SendMessageBody = z.infer<typeof sendMessageSchema>;
export type ConversationListQuery = z.infer<typeof conversationListQuerySchema>;
export type MessageListQuery = z.infer<typeof messageListQuerySchema>;
