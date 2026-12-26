"use server";

import { createClient } from "@/lib/supabase/server";
import { hasServiceRole } from "@/lib/supabase/admin";
import { checkoutSchema, firstError } from "@/lib/validation";
import { friendlyDbError, type ActionResult } from "@/lib/action-result";
import { enabledOnlineMethod, getProvider } from "@/lib/payments";
import { emailUser, templates } from "@/lib/email";
import { formatVND, shortId } from "@/lib/format";
import { checkRateLimit } from "@/lib/rate-limit";
import { issuePayOSLink } from "@/lib/payments/intents";
import { getSiteUrl } from "@/lib/env";
import { logger } from "@/lib/logger";

export interface CartCheck {
  id: string;
  title: string;
  price: number;
  stock: number;
  unit: string;
  available: boolean;
}

/** Đọc lại giá/tồn kho hiện tại của các sản phẩm trong giỏ (chỉ để hiển thị; DB tính lại khi đặt). */
export async function validateCart(listingIds: string[]): Promise<CartCheck[]> {
  const ids = listingIds.filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 50);
  if (ids.length === 0) return [];
  try {
    const supabase = await createClient();
    const { data } = await supabase.from("listings").select("id, title, price, stock, unit, status").in("id", ids);
    const map = new Map((data ?? []).map((l) => [l.id as string, l]));
    return ids.map((id) => {
      const l = map.get(id);
      return l
        ? { id, title: l.title as string, price: Number(l.price), stock: Number(l.stock), unit: l.unit as string, available: l.status === "active" && Number(l.stock) > 0 }
        : { id, title: "", price: 0, stock: 0, unit: "", available: false };
    });
  } catch {
    return [];
  }
}

export async function placeOrder(input: unknown): Promise<ActionResult<{ orderId: string; redirectUrl?: string }>> {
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

  // Chỉ gửi id + số lượng. Giá, người bán, tổng tiền, CO2e do DB (place_order) quyết định.
  const { data: orderId, error } = await supabase.rpc("place_order", {
    p_items: v.items.map((i) => ({ listing_id: i.listingId, quantity: i.quantity })),
    p_address: { full_name: v.fullName, phone: v.phone, address: v.address },
    p_payment_method: v.paymentMethod,
    p_delivery_method: v.deliveryMethod,
    p_note: v.note || null,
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
    if (!Number.isSafeInteger(total) || total <= 0) throw new Error('Missing order quote');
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
        const pay = v.paymentMethod === "payos" ? await issuePayOSLink(id) : await provider.createPayment({
          id,
          amount: total,
          description: `AgriCycle ${shortId(id)}`,
          returnUrl: `${site}/profile/orders/${id}`,
          cancelUrl: `${site}/profile/orders/${id}`,
        });
        redirectUrl = pay?.checkoutUrl;
      } catch (e) {
        logger.error("order.payment_create", e);
        // Đơn vẫn tồn tại ở trạng thái chưa thanh toán; tự hết hạn khi tác vụ giải phóng kho chạy.
      }
    }
  }

  return { ok: true, data: { orderId: id, redirectUrl } };
}
