import { Request, Response } from "express";
import { sendSuccess } from "../../utils/apiResponse";
import {
  listConversations,
  listMessages,
  markConversationRead,
  sendMessage,
  startConversation,
} from "./messaging.service";
import {
  ConversationListQuery,
  MessageListQuery,
  SendMessageBody,
  StartConversationBody,
} from "./messaging.validator";

export const start = async (req: Request, res: Response) => {
  const conversation = await startConversation(
    req.user!._id.toString(),
    req.body as StartConversationBody
  );
  return sendSuccess(res, conversation, "Conversation ready", 201);
};

export const list = async (req: Request, res: Response) => {
  const result = await listConversations(
    req.user!._id.toString(),
    req.query as unknown as ConversationListQuery
  );
  return sendSuccess(res, result, "Conversations retrieved");
};

export const messages = async (req: Request, res: Response) => {
  const result = await listMessages(
    req.params.id as string,
    req.user!._id.toString(),
    req.query as unknown as MessageListQuery
  );
  return sendSuccess(res, result, "Messages retrieved");
};

export const postMessage = async (req: Request, res: Response) => {
  const message = await sendMessage(
    req.params.id as string,
    req.user!._id.toString(),
    req.body as SendMessageBody
  );
  return sendSuccess(res, message, "Message sent", 201);
};

export const markRead = async (req: Request, res: Response) => {
  const result = await markConversationRead(
    req.params.id as string,
    req.user!._id.toString()
  );
  return sendSuccess(res, result, "Conversation marked as read");
};
