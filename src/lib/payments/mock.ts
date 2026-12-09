import { hmacSha256Hex, safeEqualHex } from "./signature";
import type { PaymentProvider, WebhookResult } from "./types";

export function mockSecret(): string {
  return process.env.PAYMENT_WEBHOOK_SECRET || "dev-mock-secret";
}

/** Nhà cung cấp giả lập cho dev/sandbox: chữ ký HMAC-SHA256 của body trong header x-signature. */
export const mockProvider: PaymentProvider = {
  name: "mock",
  async createPayment(order) {
    return { checkoutUrl: `/payment/mock?order=${encodeURIComponent(order.id)}` };
  },
  verifyWebhook(rawBody: string, headers: Headers): WebhookResult {
    const sig = headers.get("x-signature") ?? "";
    if (!sig || !safeEqualHex(sig, hmacSha256Hex(mockSecret(), rawBody))) return { valid: false };
    try {
      const b = JSON.parse(rawBody) as { orderId?: string; status?: string; ref?: string };
      if (!b.orderId) return { valid: false };
      return { valid: true, orderRef: b.orderId, refType: "order_id", paid: b.status === "paid", providerRef: b.ref ?? "mock" };
    } catch {
      return { valid: false };
    }
  },
};
