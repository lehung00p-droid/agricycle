"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { reviewSchema, firstError } from "@/lib/validation";
import { friendlyDbError, type ActionResult } from "@/lib/action-result";
import { emailItemStatusChange } from "@/lib/order-mail";
import { logger } from "@/lib/logger";

const UUID = /^[0-9a-f-]{36}$/i;

export async function cancelOrder(orderId: string): Promise<ActionResult> {
  if (!UUID.test(orderId)) return { ok: false, error: "Đơn không hợp lệ." };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: "Vui lòng đăng nhập." };
  const { error } = await supabase.rpc("cancel_order", { p_order_id: orderId });
  if (error) return { ok: false, error: friendlyDbError(error.message) };
  const { data: items } = await supabase.from("order_items").select("id").eq("order_id", orderId);
  await Promise.all((items ?? []).map((i) => emailItemStatusChange(supabase, i.id as string, auth.user!.id)));
  revalidatePath("/profile/orders");
  revalidatePath(`/profile/orders/${orderId}`);
  return { ok: true };
}

export async function confirmReceived(itemId: string, orderId: string): Promise<ActionResult> {
  if (!UUID.test(itemId)) return { ok: false, error: "Mục không hợp lệ." };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: "Vui lòng đăng nhập." };
  const { error } = await supabase.rpc("update_order_item_status", { p_item_id: itemId, p_status: "completed" });
  if (error) return { ok: false, error: friendlyDbError(error.message) };
  await emailItemStatusChange(supabase, itemId, auth.user.id);
  revalidatePath(`/profile/orders/${orderId}`);
  return { ok: true };
}

export interface ReorderLine {
  listingId: string;
  farmerId: string;
  title: string;
  price: number;
  unit: string;
  stock: number;
  imageUrl: string | null;
  quantity: number;
}

/** Lấy thông tin hiện tại của các sản phẩm trong đơn cũ để thêm lại vào giỏ. */
export async function getReorderItems(orderId: string): Promise<ActionResult<{ lines: ReorderLine[]; skipped: number }>> {
  if (!UUID.test(orderId)) return { ok: false, error: "Đơn không hợp lệ." };
  const supabase = await createClient();
  const { data: items } = await supabase.from("order_items").select("listing_id, quantity").eq("order_id", orderId);
  const ids = (items ?? []).map((i) => i.listing_id as string | null).filter((x): x is string => Boolean(x));
  if (ids.length === 0) return { ok: true, data: { lines: [], skipped: (items ?? []).length } };
  const { data: listings } = await supabase
    .from("listings")
    .select("id, farmer_id, title, price, unit, stock, image_url, status")
    .in("id", ids);
  const byId = new Map((listings ?? []).map((l) => [l.id as string, l]));
  const lines: ReorderLine[] = [];
  let skipped = 0;
  for (const it of items ?? []) {
    const l = it.listing_id ? byId.get(it.listing_id as string) : undefined;
    if (!l || l.status !== "active" || Number(l.stock) <= 0) {
      skipped++;
      continue;
    }
    lines.push({
      listingId: l.id as string,
      farmerId: l.farmer_id as string,
      title: l.title as string,
      price: Number(l.price),
      unit: l.unit as string,
      stock: Number(l.stock),
      imageUrl: (l.image_url as string | null) ?? null,
      quantity: Math.min(Number(it.quantity), Number(l.stock)),
    });
  }
  return { ok: true, data: { lines, skipped } };
}

export async function submitReview(input: unknown, orderId: string): Promise<ActionResult> {
  const parsed = reviewSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const supabase = await createClient();
  const v = parsed.data;
  const { error } = await supabase.rpc("submit_review", {
    p_order_item_id: v.orderItemId,
    p_rating: v.rating,
    p_comment: v.comment || null,
  });
  if (error) {
    logger.warn("review.failed", { code: error.code });
    return { ok: false, error: friendlyDbError(error.message) };
  }
  revalidatePath(`/profile/orders/${orderId}`);
  return { ok: true };
}
