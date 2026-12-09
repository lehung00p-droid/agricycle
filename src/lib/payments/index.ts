import { mockProvider } from "./mock";
import { payosProvider } from "./payos";
import type { PaymentMethod, PaymentProvider } from "./types";

export type { PaymentMethod, PaymentProvider, PaymentOrder, WebhookResult } from "./types";

/** Phương thức thanh toán online đang bật theo biến môi trường PAYMENT_PROVIDER. */
export function enabledOnlineMethod(): Exclude<PaymentMethod, "cod"> | null {
  const p = (process.env.PAYMENT_PROVIDER || "none").toLowerCase();
  if (p === "mock") return process.env.NODE_ENV === "production" ? null : "mock";
  if (p === "payos" && process.env.PAYOS_CLIENT_ID && process.env.PAYOS_API_KEY && process.env.PAYOS_CHECKSUM_KEY) return "payos";
  return null;
}

export function getProvider(name: string): PaymentProvider | null {
  if (name === "mock" && enabledOnlineMethod() === "mock") return mockProvider;
  if (name === "payos" && enabledOnlineMethod() === "payos") return payosProvider;
  return null; // vnpay: chưa triển khai
}
