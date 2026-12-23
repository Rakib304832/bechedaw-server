import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.middleware";
import { validateRequest } from "../../middlewares/validate.middleware";
import {
  list,
  markRead,
  messages,
  postMessage,
  start,
} from "./messaging.controller";
import {
  conversationIdParamSchema,
  conversationListQuerySchema,
  messageListQuerySchema,
  sendMessageSchema,
  startConversationSchema,
} from "./messaging.validator";

const router = Router();

router.post("/", requireAuth, validateRequest({ body: startConversationSchema }), start);
router.get("/", requireAuth, validateRequest({ query: conversationListQuerySchema }), list);
router.get(
  "/:id/messages",
  requireAuth,
  validateRequest({ params: conversationIdParamSchema, query: messageListQuerySchema }),
  messages
);
router.post(
  "/:id/messages",
  requireAuth,
  validateRequest({ params: conversationIdParamSchema, body: sendMessageSchema }),
  postMessage
);
router.patch(
  "/:id/read",
  requireAuth,
  validateRequest({ params: conversationIdParamSchema }),
  markRead
);

export default router;
