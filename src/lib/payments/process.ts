import "server-only";
import { createAdminClient, hasServiceRole } from "@/lib/supabase/admin";
import { getProvider } from "@/lib/payments";
import { logger } from "@/lib/logger";

export interface ProcessResult {
  status: number;
  body: { ok: boolean; message?: string };
}

/** Xử lý webhook thanh toán: xác thực chữ ký -> đối chiếu số tiền -> đánh dấu đã thanh toán (service_role). */
export async function processPaymentWebhook(providerName: string, rawBody: string, headers: Headers): Promise<ProcessResult> {
  const provider = getProvider(providerName);
  if (!provider) return { status: 404, body: { ok: false, message: "Nhà cung cấp không khả dụng" } };
  if (!hasServiceRole()) return { status: 503, body: { ok: false, message: "Chưa cấu hình máy chủ" } };

  const result = provider.verifyWebhook(rawBody, headers);
  if (!result.valid || !result.orderRef) {
    logger.warn("payment.webhook.invalid_signature", { provider: providerName });
    return { status: 401, body: { ok: false, message: "Chữ ký không hợp lệ" } };
  }
  if (!result.paid) return { status: 200, body: { ok: true, message: "Bỏ qua: chưa thanh toán" } };

  const admin = createAdminClient();
  let orderId = result.orderRef;
  if (result.refType === "payment_ref") {
    const { data } = await admin.from("orders").select("id").eq("payment_ref", result.orderRef).maybeSingle();
    if (!data) return { status: 404, body: { ok: false, message: "Không tìm thấy đơn" } };
    orderId = data.id as string;
  }
  const { data: order } = await admin
    .from("orders")
    .select("id, total_amount, payment_status, payment_method")
    .eq("id", orderId)
    .maybeSingle();
  if (!order || order.payment_method !== providerName) return { status: 404, body: { ok: false, message: "Không tìm thấy đơn" } };
  if (result.amount !== undefined && Number(order.total_amount) !== result.amount) {
    logger.warn("payment.webhook.amount_mismatch", { order: orderId });
    return { status: 400, body: { ok: false, message: "Số tiền không khớp" } };
  }
  if (order.payment_status === "paid") return { status: 200, body: { ok: true, message: "Đã xử lý trước đó" } };

  const { error } = await admin.rpc("mark_order_paid", { p_order_id: orderId, p_ref: result.providerRef ?? "" });
  if (error) {
    logger.error("payment.webhook.mark_paid", error);
    return { status: 500, body: { ok: false, message: "Lỗi xử lý" } };
  }
  logger.info("payment.paid", { order: orderId, provider: providerName });
  return { status: 200, body: { ok: true } };
}
