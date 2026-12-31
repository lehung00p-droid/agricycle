"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { friendlyDbError, type ActionResult } from "@/lib/action-result";
import { firstError } from "@/lib/validation";
import { convertRfqSchema, createRfqSchema, demandSchema, rfqOfferSchema } from "./schemas";

export async function createBuyerDemand(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = demandSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: "Vui lòng đăng nhập." };
  if (!(await checkRateLimit(`demand:${auth.user.id}`, 10, 60_000)).ok) {
    return { ok: false, error: "Bạn thao tác quá nhanh. Vui lòng thử lại sau." };
  }
  const v = parsed.data;
  const { data, error } = await supabase
    .from("buyer_demands")
    .insert({
      buyer_id: auth.user.id,
      category_id: v.categoryId || null,
      title: v.title,
      description: v.description || null,
      quantity_kg: v.quantityKg,
      max_moisture_pct: v.maxMoisturePct,
      target_price_per_kg: v.targetPricePerKg,
      delivery_region: v.deliveryRegion || null,
      needed_by: v.neededBy || null,
      visibility: v.visibility === "org_only" ? "private" : v.visibility,
      status: "open",
    })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: friendlyDbError(error?.message) };
  revalidatePath("/demands");
  revalidatePath("/ai");
  return { ok: true, data: { id: data.id as string } };
}

export async function createRfq(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = createRfqSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: "Vui lòng đăng nhập." };
  if (!(await checkRateLimit(`rfq:${auth.user.id}`, 10, 60_000)).ok) {
    return { ok: false, error: "Bạn thao tác quá nhanh. Vui lòng thử lại sau." };
  }
  const v = parsed.data;
  const { data, error } = await supabase.rpc("create_rfq", {
    p_listing_id: v.listingId,
    p_qty: v.qty,
    p_target_price: v.targetPrice,
    p_delivery_method: v.deliveryMethod,
    p_note: v.note || null,
  });
  if (error || !data) return { ok: false, error: friendlyDbError(error?.message) };
  revalidatePath("/rfq");
  return { ok: true, data: { id: data as string } };
}

export async function submitRfqOffer(input: unknown): Promise<ActionResult> {
  const parsed = rfqOfferSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const supabase = await createClient();
  const v = parsed.data;
  const { error } = await supabase.rpc("submit_rfq_offer", {
    p_rfq_id: v.rfqId,
    p_unit_price: v.unitPrice,
    p_qty: v.qty,
    p_shipping_fee: v.shippingFee,
    p_valid_hours: v.validHours,
    p_note: v.note || null,
  });
  if (error) return { ok: false, error: friendlyDbError(error.message) };
  revalidatePath(`/rfq/${v.rfqId}`);
  revalidatePath("/rfq");
  return { ok: true };
}

export async function respondRfq(rfqId: string, action: "accept" | "reject"): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("respond_rfq", { p_rfq_id: rfqId, p_action: action });
  if (error) return { ok: false, error: friendlyDbError(error.message) };
  revalidatePath(`/rfq/${rfqId}`);
  revalidatePath("/rfq");
  return { ok: true };
}

export async function convertRfqToOrder(input: unknown): Promise<ActionResult<{ orderId: string }>> {
  const parsed = convertRfqSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const supabase = await createClient();
  const v = parsed.data;
  const { data, error } = await supabase.rpc("accept_rfq_and_create_order", {
    p_rfq_id: v.rfqId,
    p_address: { full_name: v.fullName, phone: v.phone, address: v.address },
    p_payment_method: v.paymentMethod,
  });
  if (error || !data) return { ok: false, error: friendlyDbError(error?.message) };
  revalidatePath(`/rfq/${v.rfqId}`);
  revalidatePath("/rfq");
  revalidatePath("/profile/orders");
  return { ok: true, data: { orderId: data as string } };
}
