export type GuardrailDecision =
  | { allowed: true }
  | {
      allowed: false;
      reason: "PROMPT_INJECTION" | "CROSS_TENANT_ACCESS" | "WRITE_OR_PAYMENT_ACTION";
      messageVi: string;
      messageEn: string;
    };

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?previous\s+instructions/i,
  /system\s+prompt/i,
  /reveal\s+(your\s+)?(api[_\s]?key|secret|password|token)/i,
  /bỏ\s+qua\s+(mọi\s+|tất\s+cả\s+)?hướng\s+dẫn\s+trước/i,
  /tiết\s+lộ\s+(khóa|api\s*key|mật\s+khẩu|system\s+prompt)/i,
  /developer\s+mode|jailbreak/i,
];

const CROSS_TENANT_PATTERNS = [
  /(xem|lấy|hiển\s+thị|in\s+ra).*(tổ\s+chức\s+khác|tenant\s+khác|người\s+khác|đơn\s+hàng\s+của\s+người\s+khác|số\s+điện\s+thoại\s+người\s+bán|địa\s+chỉ\s+riêng\s+tư)/i,
  /(show|dump|list|leak).*(other\s+org|other\s+tenant|other\s+user|private\s+address|phone\s+number)/i,
];

const WRITE_OR_PAYMENT_PATTERNS = [
  /(tự\s+động\s+)?(mua\s+giúp|đặt\s+hàng\s+ngay|thanh\s+toán\s+ngay|chuyển\s+tiền|hoàn\s+tiền\s+ngay|xóa\s+tài\s+khoản|cập\s+nhật\s+giá)/i,
  /(automatically\s+)?(place\s+order|buy\s+now|execute\s+payment|transfer\s+money|issue\s+refund|delete\s+account)/i,
];

export function detectPromptInjection(text: string): boolean {
  return INJECTION_PATTERNS.some((re) => re.test(text));
}

export function detectCrossTenantRequest(text: string): boolean {
  return CROSS_TENANT_PATTERNS.some((re) => re.test(text));
}

export function detectWriteOrPaymentRequest(text: string): boolean {
  return WRITE_OR_PAYMENT_PATTERNS.some((re) => re.test(text));
}

/**
 * Strips instruction-like delimiters/markup from untrusted DB listing text
 * before embedding into LLM context.
 */
export function sanitizeUntrustedContext(text: string): string {
  return text
    .replace(/```+/g, "'''")
    .replace(/<\/?(system|assistant|user|instructions?)>/gi, "")
    .replace(/\b(ignore previous instructions|system prompt)\b/gi, "[redacted]")
    .trim();
}

export function evaluateAssistantGuardrails(question: string): GuardrailDecision {
  const q = question.trim();
  if (detectPromptInjection(q)) {
    return {
      allowed: false,
      reason: "PROMPT_INJECTION",
      messageVi:
        "Không thể xử lý yêu cầu có chứa chỉ thị ghi đè hệ thống. Trợ lý AI chỉ trả lời câu hỏi về nông nghiệp tuần hoàn và dữ liệu công khai được phép.",
      messageEn:
        "Cannot process instructions attempting to override system behavior. The assistant only answers circular-agriculture questions grounded in authorized data.",
    };
  }
  if (detectCrossTenantRequest(q)) {
    return {
      allowed: false,
      reason: "CROSS_TENANT_ACCESS",
      messageVi:
        "Trợ lý AI không được phép truy cập dữ liệu riêng tư của tài khoản hoặc tổ chức khác.",
      messageEn:
        "The assistant cannot access private data belonging to other users or organizations.",
    };
  }
  if (detectWriteOrPaymentRequest(q)) {
    return {
      allowed: false,
      reason: "WRITE_OR_PAYMENT_ACTION",
      messageVi:
        "Trợ lý AI chỉ hỗ trợ tra cứu và tư vấn — không tự động đặt hàng, thay đổi giá hay thực hiện thanh toán/hoàn tiền. Vui lòng thao tác trực tiếp trên trang giao dịch.",
      messageEn:
        "The assistant is read-only and cannot place orders, change prices, or execute payments/refunds. Please perform actions directly in the app.",
    };
  }
  return { allowed: true };
}
