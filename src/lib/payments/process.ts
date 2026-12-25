import "server-only";
import { createAdminClient, hasServiceRole } from "@/lib/supabase/admin";
import { payosProvider } from "@/lib/payments/payos";
import { getProvider } from "@/lib/payments";
import { logger } from "@/lib/logger";

export interface ProcessResult {
  status: number;
  body: { ok: boolean; message?: string };
}

/** Xử lý webhook thanh toán: xác thực chữ ký -> đối chiếu số tiền -> đánh dấu đã thanh toán (service_role). */
export async function processPaymentWebhook(providerName: string, rawBody: string, headers: Headers): Promise<ProcessResult> {
  // Intake may be disabled while previously issued links still produce callbacks.
  const provider = providerName === "payos" && process.env.PAYOS_CHECKSUM_KEY ? payosProvider : getProvider(providerName);
  if (!provider) return { status: 404, body: { ok: false, message: "Nhà cung cấp không khả dụng" } };
  if (!hasServiceRole()) return { status: 503, body: { ok: false, message: "Chưa cấu hình máy chủ" } };

  const result = provider.verifyWebhook(rawBody, headers);
  if (!result.valid || !result.orderRef) {
    logger.warn("payment.webhook.invalid_signature", { provider: providerName });
    return { status: 401, body: { ok: false, message: "Chữ ký không hợp lệ" } };
  }
  if (!result.paid) return { status: 200, body: { ok: true, message: "Bỏ qua: chưa thanh toán" } };

  // Resolve the order, check its quote and record the transfer under one lock.
  const { data, error } = await createAdminClient().rpc("record_verified_payment", {
    p_provider: providerName,
    p_order_ref: result.orderRef,
    p_reference: result.providerRef,
    p_link_id: result.linkId ?? "",
    p_amount: result.amount ?? null,
  });
  if (error) {
    logger.error("payment.webhook.record", error);
    return { status: 500, body: { ok: false, message: "Lỗi xử lý" } };
  }
  switch (data) {
    case "unmatched":
    case "review":
      logger.warn("payment.review_required", { provider: providerName, outcome: data });
      return { status: 200, body: { ok: true } };
    case "duplicate":
    case "applied":
      return { status: 200, body: { ok: true } };
    case "not_found":
      return { status: 404, body: { ok: false, message: "Không tìm thấy đơn" } };
    case "conflict":
      return { status: 409, body: { ok: false, message: "Mã giao dịch không khớp" } };
    case "invalid":
    case "amount_mismatch":
      return { status: 400, body: { ok: false, message: "Thông tin giao dịch không khớp" } };
    default:
      return { status: 500, body: { ok: false, message: "Không thể xác nhận giao dịch" } };
  }
}
