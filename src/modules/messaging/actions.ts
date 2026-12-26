"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { friendlyDbError, type ActionResult } from "@/lib/action-result";
import { firstError } from "@/lib/validation";
import { sendMessageSchema } from "./schemas";

export async function startConversation(input: {
  sellerId: string;
  listingId?: string;
  rfqId?: string;
  orderId?: string;
}): Promise<ActionResult<{ id: string }>> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: "Vui lòng đăng nhập." };
  const { data, error } = await supabase.rpc("get_or_create_conversation", {
    p_seller_id: input.sellerId,
    p_listing_id: input.listingId ?? null,
    p_rfq_id: input.rfqId ?? null,
    p_order_id: input.orderId ?? null,
  });
  if (error || !data) return { ok: false, error: friendlyDbError(error?.message) };
  revalidatePath("/messages");
  return { ok: true, data: { id: data as string } };
}

export async function sendMessage(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = sendMessageSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: "Vui lòng đăng nhập." };
  if (!(await checkRateLimit(`msg:${auth.user.id}`, 30, 60_000)).ok) {
    return { ok: false, error: "Bạn gửi tin nhắn quá nhanh. Vui lòng chờ giây lát." };
  }
  const { data, error } = await supabase.rpc("send_message", {
    p_conversation_id: parsed.data.conversationId,
    p_body: parsed.data.body,
    p_message_type: parsed.data.messageType,
    p_metadata: {},
  });
  if (error || !data) return { ok: false, error: friendlyDbError(error?.message) };
  revalidatePath(`/messages/${parsed.data.conversationId}`);
  revalidatePath("/messages");
  return { ok: true, data: { id: data as string } };
}
