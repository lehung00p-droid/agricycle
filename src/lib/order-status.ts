import type { OrderStatus } from "@/lib/types";

export const STATUS_LABEL: Record<OrderStatus, string> = {
  pending: "Chờ xác nhận",
  confirmed: "Đã xác nhận",
  shipping: "Đang giao",
  completed: "Hoàn thành",
  cancelled: "Đã hủy",
};

export const STATUS_CLASS: Record<OrderStatus, string> = {
  pending: "bg-yellow-100 text-yellow-800",
  confirmed: "bg-blue-100 text-blue-800",
  shipping: "bg-purple-100 text-purple-800",
  completed: "bg-green-100 text-green-800",
  cancelled: "bg-red-100 text-red-800",
};

export const PAYMENT_LABEL: Record<string, string> = {
  cod: "Thanh toán khi nhận hàng (COD)",
  mock: "Thanh toán online (thử nghiệm)",
  payos: "PayOS",
  vnpay: "VNPay",
};

export const PAYMENT_STATUS_LABEL: Record<string, string> = {
  unpaid: "Chưa thanh toán",
  paid: "Đã thanh toán",
  failed: "Thanh toán thất bại",
  refunded: "Đã hoàn tiền",
};

/** Bước tiếp theo hợp lệ cho người bán. */
export function nextFarmerStatus(s: OrderStatus): { to: OrderStatus; label: string } | null {
  if (s === "pending") return { to: "confirmed", label: "Xác nhận" };
  if (s === "confirmed") return { to: "shipping", label: "Bắt đầu giao" };
  if (s === "shipping") return { to: "completed", label: "Hoàn thành" };
  return null;
}

export function farmerCanCancel(s: OrderStatus): boolean {
  return s === "pending" || s === "confirmed" || s === "shipping";
}

export const TIMELINE: OrderStatus[] = ["pending", "confirmed", "shipping", "completed"];
