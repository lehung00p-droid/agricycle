"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasServiceRole } from "@/lib/supabase/admin";
import { checkoutSchema, firstError } from "@/lib/validation";
import { friendlyDbError, type ActionResult } from "@/lib/action-result";
import { enabledOnlineMethod, getProvider } from "@/lib/payments";
import { emailUser, templates } from "@/lib/email";
import { formatVND, shortId } from "@/lib/format";
import { checkRateLimit } from "@/lib/rate-limit";
import { issuePayOSLink } from "@/lib/payments/intents";
import { getSiteUrl } from "@/lib/env";
import { logger } from "@/lib/logger";
import { normalizeBulkTiers, quoteCartLines, type BulkTier } from "@/lib/pricing";

export interface CartCheck {
  id: string;
  title: string;
  price: number;
  effectivePrice: number;
  lineTotal: number;
  discountPerUnit: number;
  stock: number;
  minOrderQty: number;
  bulkTiers: BulkTier[];
  unit: string;
  available: boolean;
  belowMoq: boolean;
  overStock: boolean;
}

export interface CheckoutQuote {
  checks: CartCheck[];
  subtotal: number;
  shippingFee: number;
  total: number;
  blocked: boolean;
}

async function readShippingSettings(supabase: Awaited<ReturnType<typeof createClient>>): Promise<{ flatFee: number; freeOver: number }> {
  const { data } = await supabase
    .from("settings")
    .select("key, value")
    .in("key", ["shipping.flat_fee", "shipping.free_over"]);
  let flatFee = 0;
  let freeOver = 0;
  for (const row of data ?? []) {
    const val = Number(row.value);
    if (!Number.isFinite(val)) continue;
    if (row.key === "shipping.flat_fee") flatFee = val;
    if (row.key === "shipping.free_over") freeOver = val;
  }
  return { flatFee, freeOver };
}

/**
 * Shared server-side quote matching SQL effective_unit_price and place_order shipping logic.
 * Never trusts client-submitted prices or fees.
 */
export async function quoteCheckout(
  rawItems: { listingId: string; quantity: number }[],
  deliveryMethod: "ship" | "pickup" = "ship"
): Promise<CheckoutQuote> {
  const items = rawItems
    .filter((i) => /^[0-9a-f-]{36}$/i.test(i.listingId))
    .slice(0, 50)
    .map((i) => ({
      listingId: i.listingId,
      quantity: Math.max(1, Math.floor(Number(i.quantity) || 1)),
    }));
  if (items.length === 0) {
    return { checks: [], subtotal: 0, shippingFee: 0, total: 0, blocked: false };
  }
  try {
    const supabase = await createClient();
    const ids = items.map((i) => i.listingId);
    const [{ data }, shipping] = await Promise.all([
      supabase
        .from("listings")
        .select("id, title, price, stock, unit, status, min_order_qty, bulk_tiers")
        .in("id", ids),
      readShippingSettings(supabase),
    ]);
    const map = new Map((data ?? []).map((l) => [l.id as string, l]));

    const quote = quoteCartLines(
      items.map((i) => {
        const l = map.get(i.listingId);
        if (!l) {
          return {
            listingId: i.listingId,
            basePrice: 0,
            bulkTiers: [],
            quantity: i.quantity,
            stock: 0,
            minOrderQty: 1,
            available: false,
          };
        }
        return {
          listingId: i.listingId,
          basePrice: Number(l.price),
          bulkTiers: normalizeBulkTiers(l.bulk_tiers),
          quantity: i.quantity,
          stock: Number(l.stock),
          minOrderQty: Number(l.min_order_qty ?? 1),
          available: l.status === "active" && Number(l.stock) > 0,
        };
      }),
      { deliveryMethod, flatFee: shipping.flatFee, freeOver: shipping.freeOver }
    );

    const checks: CartCheck[] = items.map((i, idx) => {
      const l = map.get(i.listingId);
      const q = quote.lines[idx];
      return {
        id: i.listingId,
        title: (l?.title as string) ?? "",
        price: q.basePrice,
        effectivePrice: q.unitPrice,
        lineTotal: q.lineTotal,
        discountPerUnit: q.discountPerUnit,
        stock: l ? Number(l.stock) : 0,
        minOrderQty: q.minOrderQty,
        bulkTiers: normalizeBulkTiers(l?.bulk_tiers),
        unit: (l?.unit as string) ?? "",
        available: !q.unavailable,
        belowMoq: q.belowMoq,
        overStock: q.overStock,
      };
    });

    return {
      checks,
      subtotal: quote.subtotal,
      shippingFee: quote.shippingFee,
      total: quote.total,
      blocked: quote.blocked,
    };
  } catch {
    return { checks: [], subtotal: 0, shippingFee: 0, total: 0, blocked: false };
  }
}

/** Backward-compatible helper returning per-listing cart validation + effective prices. */
export async function validateCart(
  input: string[] | { listingId: string; quantity: number }[],
  deliveryMethod: "ship" | "pickup" = "ship"
): Promise<CartCheck[]> {
  const normalized = input.map((item) =>
    typeof item === "string" ? { listingId: item, quantity: 1 } : item
  );
  const q = await quoteCheckout(normalized, deliveryMethod);
  return q.checks;
}

export async function placeOrder(
  input: unknown
): Promise<ActionResult<{ orderId: string; redirectUrl?: string }>> {
  const parsed = checkoutSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const v = parsed.data;

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: "Vui lòng đăng nhập để đặt hàng." };

  const rl = await checkRateLimit(`order:${auth.user.id}`, 10, 60_000);
  if (!rl.ok) return { ok: false, error: "Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút." };

  if (v.paymentMethod !== "cod" && (!hasServiceRole() || enabledOnlineMethod() !== v.paymentMethod)) {
    return { ok: false, error: "Phương thức thanh toán này hiện chưa khả dụng." };
  }

  // Always verify live total against user-confirmed expectedTotal on new orders (even when idempotencyKey is sent).
  // Only bypass drift rejection if this exact idempotencyKey ALREADY committed an order (true lost-response network retry).
  if (v.expectedTotal !== undefined) {
    let hasCommittedIdempotentOrder = false;
    if (v.idempotencyKey && hasServiceRole()) {
      try {
        const { data: existingKey } = await createAdminClient()
          .from("order_idempotency_keys")
          .select("order_id")
          .eq("buyer_id", auth.user.id)
          .eq("idempotency_key", v.idempotencyKey)
          .maybeSingle();
        hasCommittedIdempotentOrder = Boolean(existingKey?.order_id);
      } catch {
        hasCommittedIdempotentOrder = false;
      }
    }

    if (!hasCommittedIdempotentOrder) {
      const live = await quoteCheckout(v.items, v.deliveryMethod);
      if (live.blocked) {
        return {
          ok: false,
          error: "Một số sản phẩm đã hết hàng, thay đổi số lượng tối thiểu hoặc không còn bán. Vui lòng kiểm tra lại giỏ hàng.",
        };
      }
      if (live.total !== v.expectedTotal) {
        return {
          ok: false,
          error: `Giá hoặc phí vận chuyển vừa thay đổi (${formatVND(live.total)}). Vui lòng kiểm tra và xác nhận lại.`,
        };
      }
    }
  }

  // Chỉ gửi id + số lượng (+ idempotency key). Giá, người bán, tổng tiền, CO2e do DB (place_order) quyết định.
  const { data: orderId, error } = await supabase.rpc("place_order", {
    p_items: v.items.map((i) => ({ listing_id: i.listingId, quantity: i.quantity })),
    p_address: { full_name: v.fullName, phone: v.phone, address: v.address },
    p_payment_method: v.paymentMethod,
    p_delivery_method: v.deliveryMethod,
    p_note: v.note || null,
    p_idempotency_key: v.idempotencyKey ?? null,
  });
  if (error || !orderId) {
    logger.warn("order.place_failed", { code: error?.code });
    return { ok: false, error: friendlyDbError(error?.message) };
  }
  const id = orderId as string;

  const { data: order } = await supabase.from("orders").select("total_amount").eq("id", id).maybeSingle();
  const { data: items } = await supabase.from("order_items").select("farmer_id").eq("order_id", id);
  const total = Number(order?.total_amount);

  // Email (không làm hỏng đơn nếu lỗi)
  try {
    if (!Number.isSafeInteger(total) || total <= 0) throw new Error("Missing order quote");
    const t = templates.orderPlacedBuyer(shortId(id), formatVND(total));
    await emailUser(auth.user.id, t);
    const farmers = [...new Set((items ?? []).map((i) => i.farmer_id as string))];
    await Promise.all(farmers.map((f) => emailUser(f, templates.orderPlacedFarmer(shortId(id)))));
  } catch (e) {
    logger.error("order.email", e);
  }

  let redirectUrl: string | undefined;
  if (v.paymentMethod !== "cod") {
    const provider = getProvider(v.paymentMethod);
    if (provider && Number.isSafeInteger(total) && total > 0) {
      try {
        const site = getSiteUrl();
        const pay =
          v.paymentMethod === "payos"
            ? await issuePayOSLink(id)
            : await provider.createPayment({
                id,
                amount: total,
                description: `AgriCycle ${shortId(id)}`,
                returnUrl: `${site}/profile/orders/${id}`,
                cancelUrl: `${site}/profile/orders/${id}`,
              });
        redirectUrl = pay?.checkoutUrl;
      } catch (e) {
        logger.error("order.payment_create", e);
      }
    }
  }

  return { ok: true, data: { orderId: id, redirectUrl } };
}
