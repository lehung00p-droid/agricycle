import { z } from "zod";

export const sendMessageSchema = z.object({
  conversationId: z.string().uuid(),
  body: z.string().trim().min(1, "Vui lòng nhập nội dung").max(4000),
  messageType: z.enum(["text", "quote_card"]).default("text"),
});
