"use server";

import { createClient } from "@/lib/supabase/server";
import { processPaymentWebhook } from "@/lib/payments/process";
import { hmacSha256Hex } from "@/lib/payments/signature";
import { mockSecret } from "@/lib/payments/mock";
import type { ActionResult } from "@/lib/action-result";

/** Mô phỏng nhà cung cấp gọi webhook (có ký HMAC) sau khi người dùng "thanh toán" ở cổng thử nghiệm. */
export async function mockPay(orderId: string, outcome: "paid" | "failed"): Promise<ActionResult> {
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) return { ok: false, error: "Đơn không hợp lệ." };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: "Vui lòng đăng nhập." };
  const { data: order } = await supabase.from("orders").select("id").eq("id", orderId).eq("buyer_id", auth.user.id).maybeSingle();
  if (!order) return { ok: false, error: "Không tìm thấy đơn." };

  const body = JSON.stringify({ orderId, status: outcome, ref: `MOCK-${Date.now()}` });
  const headers = new Headers({ "x-signature": hmacSha256Hex(mockSecret(), body) });
  const res = await processPaymentWebhook("mock", body, headers);
  return res.body.ok ? { ok: true } : { ok: false, error: res.body.message ?? "Thanh toán thất bại" };
}
