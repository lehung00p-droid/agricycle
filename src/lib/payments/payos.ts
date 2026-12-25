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
    const { orderCode, expiredAt } = order;
    if (!Number.isSafeInteger(orderCode) || !expiredAt || !Number.isInteger(expiredAt) ||
        expiredAt <= Date.now()/1000 || expiredAt > 2147483647) throw new Error("Invalid payment intent");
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
      body: JSON.stringify({ ...body, expiredAt, signature }),
      signal: AbortSignal.timeout(10000),
    });
    const d = await checkedResponse(res, checksum);
    if (d.orderCode !== orderCode || d.amount !== order.amount || d.status !== "PENDING" ||
        typeof d.paymentLinkId !== "string" || !d.paymentLinkId ||
        typeof d.checkoutUrl !== "string" || new URL(d.checkoutUrl).origin !== "https://pay.payos.vn")
      throw new Error("Unexpected PayOS link");
    return { checkoutUrl: d.checkoutUrl, paymentRef: String(orderCode), linkId:d.paymentLinkId };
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
          (d.paymentLinkId != null && (typeof d.paymentLinkId !== "string" || d.paymentLinkId.length > 200)) ||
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
        linkId: typeof d.paymentLinkId === "string" ? d.paymentLinkId : "",
        amount: d.amount,
      };
    } catch {
      return { valid: false };
    }
  },
};

async function checkedResponse(res: Response, checksum: string): Promise<Record<string, unknown>> {
  const { code, data, signature } = await res.json();
  if (!res.ok || code !== "00" || !data || typeof data !== "object" || typeof signature !== "string")
    throw new Error("PayOS request failed");
  const fields = Object.fromEntries(Object.entries(data).map(([key, value]) =>
    [key, value == null ? null : typeof value === "object" ? JSON.stringify(value) : String(value)]));
  const expected = hmacSha256Hex(checksum, payosSignString(fields));
  if (!safeEqualHex(expected, signature.toLowerCase())) throw new Error("Unverified PayOS response");
  return data;
}

// Never assume a timeout means that the remote link was cancelled.
export async function retirePayOSLink(code: string, link: string | null, amount: number) {
  const client = process.env.PAYOS_CLIENT_ID;
  const key = process.env.PAYOS_API_KEY;
  const checksum = process.env.PAYOS_CHECKSUM_KEY;
  if (!client || !key || !checksum || !/^\d+$/.test(code)) throw new Error("Missing PayOS configuration");
  const request = async (cancel: boolean) => {
    const res = await fetch(`${BASE}/v2/payment-requests/${code}${cancel ? "/cancel" : ""}`, {
      method: cancel ? "POST" : "GET", cache: "no-store", signal: AbortSignal.timeout(10000),
      headers: { "Content-Type": "application/json", "x-client-id":client, "x-api-key":key },
      body: cancel ? JSON.stringify({ cancellationReason:"Order superseded" }) : undefined,
    });
    const d = await checkedResponse(res, checksum);
    if (String(d.orderCode) !== code || !d.id || typeof d.id !== "string" || (link && d.id !== link) ||
        d.amount !== amount || d.amountPaid !== 0 || !Array.isArray(d.transactions) || d.transactions.length)
      throw new Error("Payment reconciliation required");
    return {id:d.id, status:d.status};
  };
  const current = await request(false);
  const closed = current.status === "PENDING" ? await request(true) : current;
  if (closed.id !== current.id || !["CANCELLED","EXPIRED"].includes(String(closed.status)))
    throw new Error("Cancellation not confirmed");
  return closed.id;
}
