"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { orderStatusSchema, firstError } from "@/lib/validation";
import { friendlyDbError, type ActionResult } from "@/lib/action-result";
import { tryRetireAfterCancel } from "@/lib/payments/intents";
import { emailItemStatusChange } from "@/lib/order-mail";

const deliveryReceiptSchema = z.object({
  itemId: z.string().uuid(),
  deliveredQty: z.number().int().min(0).max(100000),
  weighbridgeKg: z.number().min(0).max(10000000).nullable().optional(),
  qualityNote: z.string().trim().max(1000).optional(),
});

const codCollectionSchema = z.object({
  itemId: z.string().uuid(),
  collectedAmount: z.number().int().min(0).max(100000000000),
  receiptRef: z.string().trim().max(120).optional(),
});

const stockReturnSchema = z.object({
  itemId: z.string().uuid(),
  returnQty: z.number().int().min(1).max(100000),
});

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

export async function submitDeliveryReceipt(input: unknown): Promise<ActionResult> {
  const parsed = deliveryReceiptSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: "Vui lòng đăng nhập." };
  const { error } = await supabase.rpc("submit_delivery_receipt", {
    p_item_id: parsed.data.itemId,
    p_delivered_qty: parsed.data.deliveredQty,
    p_weighbridge_kg: parsed.data.weighbridgeKg ?? null,
    p_evidence_paths: [],
    p_quality_note: parsed.data.qualityNote || null,
  });
  if (error) return { ok: false, error: friendlyDbError(error.message) };
  revalidatePath("/farmer/orders");
  revalidatePath("/profile/orders");
  return { ok: true };
}

export async function recordCodCollection(input: unknown): Promise<ActionResult> {
  const parsed = codCollectionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: "Vui lòng đăng nhập." };
  const { error } = await supabase.rpc("record_cod_collection", {
    p_item_id: parsed.data.itemId,
    p_collected_amount: parsed.data.collectedAmount,
    p_receipt_ref: parsed.data.receiptRef || null,
  });
  if (error) return { ok: false, error: friendlyDbError(error.message) };
  revalidatePath("/farmer/orders");
  revalidatePath("/admin/reconciliation");
  return { ok: true };
}

export async function confirmReceiptStockReturn(input: unknown): Promise<ActionResult> {
  const parsed = stockReturnSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: "Vui lòng đăng nhập." };
  const { error } = await supabase.rpc("confirm_receipt_stock_return", {
    p_item_id: parsed.data.itemId,
    p_return_qty: parsed.data.returnQty,
  });
  if (error) return { ok: false, error: friendlyDbError(error.message) };
  revalidatePath("/farmer/orders");
  revalidatePath("/farmer/listings");
  revalidatePath("/admin/reconciliation");
  return { ok: true };
}
