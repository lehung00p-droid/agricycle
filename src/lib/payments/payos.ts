import { hmacSha256Hex, safeEqualHex } from "./signature";
import type { PaymentProvider, WebhookResult } from "./types";

/**
 * PayOS (https://payos.vn). Cài đặt theo tài liệu công khai; CHƯA kiểm thử với sandbox thật
 * (cần khóa của người dùng). Bật bằng PAYMENT_PROVIDER=payos + PAYOS_* trong biến môi trường.
 */
const BASE = "https://api-merchant.payos.vn";

/** Chuỗi ký: các trường sắp xếp theo alphabet, dạng key=value nối bằng & */
export function payosSignString(obj: Record<string, string | number | null | undefined>): string {
  return Object.keys(obj)
    .filter((key) => obj[key] !== undefined)
    .sort()
    .map((k) => `${k}=${obj[k] == null || obj[k] === "null" || obj[k] === "undefined" ? "" : obj[k]}`)
    .join("&");
}

export function orderCodeFromId(id: string): number {
  return parseInt(id.replace(/-/g, "").slice(0, 12), 16);
}

export const payosProvider: PaymentProvider = {
  name: "payos",
  async createPayment(order) {
    const clientId = process.env.PAYOS_CLIENT_ID;
    const apiKey = process.env.PAYOS_API_KEY;
    const checksum = process.env.PAYOS_CHECKSUM_KEY;
    if (!clientId || !apiKey || !checksum) throw new Error("PayOS chưa được cấu hình");
    const orderCode = orderCodeFromId(order.id);
    const body = {
      orderCode,
      amount: Math.round(order.amount),
      description: order.description.slice(0, 25),
      cancelUrl: order.cancelUrl,
      returnUrl: order.returnUrl,
    };
    const signature = hmacSha256Hex(checksum, payosSignString(body));
    const res = await fetch(`${BASE}/v2/payment-requests`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-client-id": clientId, "x-api-key": apiKey },
      body: JSON.stringify({ ...body, signature }),
    });
    const json = (await res.json()) as { code?: string; data?: { checkoutUrl?: string } };
    if (!res.ok || json.code !== "00" || !json.data?.checkoutUrl) throw new Error("PayOS từ chối tạo thanh toán");
    return { checkoutUrl: json.data.checkoutUrl, paymentRef: String(orderCode) };
  },
  verifyWebhook(rawBody: string): WebhookResult {
    const checksum = process.env.PAYOS_CHECKSUM_KEY;
    if (!checksum) return { valid: false };
    try {
      const b = JSON.parse(rawBody) as { code?: string; success?: boolean; data?: Record<string, string | number | null>; signature?: string };
      const d = b.data;
      if (!d || typeof d !== "object" || Array.isArray(d) ||
          typeof b.signature !== "string" || !/^[a-f0-9]{64}$/i.test(b.signature) ||
          typeof b.success !== "boolean" || typeof b.code !== "string" ||
          typeof d.code !== "string" || d.currency !== "VND" ||
          typeof d.orderCode !== "number" || !Number.isSafeInteger(d.orderCode) || d.orderCode < 0 ||
          typeof d.amount !== "number" || !Number.isSafeInteger(d.amount) || d.amount <= 0 ||
          typeof d.reference !== "string" || !d.reference.trim() || d.reference.length > 200 ||
          Object.values(d).some(v => v !== null && typeof v !== "string" && typeof v !== "number")) {
        return { valid: false };
      }
      const expected = hmacSha256Hex(checksum, payosSignString(d));
      if (!safeEqualHex(expected, b.signature.toLowerCase())) return { valid: false };
      return {
        valid: true,
        orderRef: String(d.orderCode),
        refType: "payment_ref",
        paid: b.success === true && b.code === "00" && d.code === "00",
        providerRef: d.reference,
        amount: d.amount,
      };
    } catch {
      return { valid: false };
    }
  },
};
