"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { reviewSchema, firstError } from "@/lib/validation";
import { friendlyDbError, type ActionResult } from "@/lib/action-result";
import { emailItemStatusChange } from "@/lib/order-mail";
import { logger } from "@/lib/logger";
import { enabledOnlineMethod } from "@/lib/payments";
import { issuePayOSLink, tryRetireAfterCancel } from "@/lib/payments/intents";
import { checkRateLimit } from "@/lib/rate-limit";

const UUID = /^[0-9a-f-]{36}$/i;

const confirmReceiptSchema = z.object({
  itemId: z.string().uuid(),
  orderId: z.string().uuid(),
  acceptedQty: z.number().int().min(0).max(100000),
  action: z.enum(["accept", "partial_accept", "reject", "request_revision"]),
  reason: z.string().trim().max(1000).optional(),
});

const openDisputeSchema = z.object({
  orderItemId: z.string().uuid(),
  orderId: z.string().uuid(),
  reasonCode: z.enum(["short_delivery", "quality_mismatch", "damaged", "non_delivery", "payment_discrepancy", "other"]),
  description: z.string().trim().min(10, "Mô tả khiếu nại cần ít nhất 10 ký tự.").max(2000),
  evidenceRef: z.string().trim().max(200).optional(),
});

const disputeMsgSchema = z.object({
  disputeId: z.string().uuid(),
  orderId: z.string().uuid(),
  body: z.string().trim().min(1, "Vui lòng nhập nội dung.").max(2000),
});

export async function replacementLink(orderId: string): Promise<ActionResult<{ url: string }>> {
  const unavailable = { ok: false as const, error: "Chưa thể cấp liên kết mới. Nếu đã chuyển khoản, vui lòng chờ đối soát." };
  if (!UUID.test(orderId) || enabledOnlineMethod() !== "payos") return unavailable;
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user || !(await checkRateLimit("replacement:" + user.id, 5, 60000)).ok) return unavailable;
  const { data } = await db.from("orders").select("id").eq("id", orderId).eq("buyer_id", user.id)
    .eq("status", "pending").eq("payment_status", "unpaid").eq("payment_method", "payos")
    .eq("reconciliation_hold", false).gt("obligation_version", 1).maybeSingle();
  if (!data) return unavailable;
  try {
    const link = await issuePayOSLink(orderId);
    return link ? { ok: true, data: { url: link.checkoutUrl } } : unavailable;
  } catch {
    logger.error("payment.replacement.failed");
    return unavailable;
  }
}

export async function cancelOrder(orderId: string): Promise<ActionResult> {
  if (!UUID.test(orderId)) return { ok: false, error: "Đơn không hợp lệ." };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: "Vui lòng đăng nhập." };
  const { error } = await supabase.rpc("cancel_order", { p_order_id: orderId });
  if (error) return { ok: false, error: friendlyDbError(error.message) };
  await tryRetireAfterCancel(orderId);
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

export async function confirmDeliveryReceipt(input: unknown): Promise<ActionResult> {
  const parsed = confirmReceiptSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: "Vui lòng đăng nhập." };
  const { error } = await supabase.rpc("confirm_delivery_receipt", {
    p_item_id: parsed.data.itemId,
    p_accepted_qty: parsed.data.acceptedQty,
    p_action: parsed.data.action,
    p_reason: parsed.data.reason || null,
    p_evidence_paths: [],
  });
  if (error) return { ok: false, error: friendlyDbError(error.message) };
  revalidatePath(`/profile/orders/${parsed.data.orderId}`);
  revalidatePath("/farmer/orders");
  revalidatePath("/admin/reconciliation");
  return { ok: true };
}

export async function openOrderDispute(input: unknown): Promise<ActionResult> {
  const parsed = openDisputeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: "Vui lòng đăng nhập." };
  const { error } = await supabase.rpc("open_order_dispute", {
    p_order_item_id: parsed.data.orderItemId,
    p_reason_code: parsed.data.reasonCode,
    p_description: parsed.data.description,
    p_evidence_refs: parsed.data.evidenceRef ? [parsed.data.evidenceRef] : [],
  });
  if (error) {
    if (error.code === "23505") return { ok: false, error: "Mục hàng này đang có khiếu nại chờ xử lý." };
    return { ok: false, error: friendlyDbError(error.message) };
  }
  revalidatePath(`/profile/orders/${parsed.data.orderId}`);
  revalidatePath("/farmer/orders");
  revalidatePath("/admin/reconciliation");
  return { ok: true };
}

export async function addDisputeMessage(input: unknown): Promise<ActionResult> {
  const parsed = disputeMsgSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: "Vui lòng đăng nhập." };
  const { error } = await supabase.rpc("add_dispute_message", {
    p_dispute_id: parsed.data.disputeId,
    p_body: parsed.data.body,
    p_evidence_refs: [],
  });
  if (error) return { ok: false, error: friendlyDbError(error.message) };
  revalidatePath(`/profile/orders/${parsed.data.orderId}`);
  revalidatePath("/admin/reconciliation");
  return { ok: true };
}
