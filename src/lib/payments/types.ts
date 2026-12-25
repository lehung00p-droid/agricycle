export type PaymentMethod = "cod" | "mock" | "payos" | "vnpay";

export interface PaymentOrder {
  id: string;
  amount: number;
  orderCode?: number;
  expiredAt?: number;
  description: string;
  returnUrl: string;
  cancelUrl: string;
}

export interface WebhookResult {
  valid: boolean;
  orderRef?: string; // id đơn hoặc mã tham chiếu của nhà cung cấp
  refType?: "order_id" | "payment_ref";
  paid?: boolean;
  linkId?: string;
  providerRef?: string;
  /** Số tiền nhà cung cấp báo đã thu (nếu có) để đối chiếu với đơn. */
  amount?: number;
}

export interface PaymentProvider {
  readonly name: Exclude<PaymentMethod, "cod">;
  /** Tạo phiên thanh toán, trả về URL để chuyển người dùng tới. */
  createPayment(order: PaymentOrder): Promise<{ checkoutUrl: string; paymentRef?: string; linkId?: string }>;
  /** Xác thực chữ ký + đọc kết quả từ webhook. rawBody là chuỗi gốc chưa parse. */
  verifyWebhook(rawBody: string, headers: Headers): WebhookResult;
}
