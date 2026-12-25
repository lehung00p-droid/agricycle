"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { orderStatusSchema, firstError } from "@/lib/validation";
import { friendlyDbError, type ActionResult } from "@/lib/action-result";
import { tryRetireAfterCancel } from "@/lib/payments/intents";
import { emailItemStatusChange } from "@/lib/order-mail";

/** Người bán đổi trạng thái 1 mục đơn. Quyền + chuyển trạng thái được kiểm tra trong RPC/trigger. */
export async function setItemStatus(input: { itemId: string; status: string }): Promise<ActionResult> {
  const parsed = orderStatusSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: "Vui lòng đăng nhập." };
  const { error } = await supabase.rpc("update_order_item_status", { p_item_id: parsed.data.itemId, p_status: parsed.data.status });
  if (error) return { ok: false, error: friendlyDbError(error.message) };
  if (parsed.data.status === "cancelled") {
    const { data } = await supabase.from("order_items").select("order_id").eq("id", parsed.data.itemId).maybeSingle();
    if (data?.order_id) await tryRetireAfterCancel(data.order_id);
  }
  await emailItemStatusChange(supabase, parsed.data.itemId, auth.user.id);
  revalidatePath("/farmer/orders");
  revalidatePath("/dashboard");
  return { ok: true };
}
