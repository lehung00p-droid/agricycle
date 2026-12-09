import { beforeEach, describe, expect, it } from "vitest";
import { hmacSha256Hex, safeEqualHex } from "@/lib/payments/signature";
import { clientIp, rateLimit, resetRateLimits } from "@/lib/rate-limit";
import { farmerCanCancel, nextFarmerStatus } from "@/lib/order-status";
import { checkoutSchema, listingSchema, orderStatusSchema } from "@/lib/validation";

describe("chữ ký thanh toán", () => {
  it("HMAC ổn định và so sánh an toàn", () => {
    const a = hmacSha256Hex("secret", "order=1&amount=100");
    expect(a).toBe(hmacSha256Hex("secret", "order=1&amount=100"));
    expect(safeEqualHex(a, a)).toBe(true);
    expect(safeEqualHex(a, hmacSha256Hex("secret", "order=1&amount=101"))).toBe(false);
    expect(safeEqualHex(a, hmacSha256Hex("other", "order=1&amount=100"))).toBe(false);
  });
  it("độ dài khác nhau không ném lỗi", () => {
    expect(safeEqualHex("abc", "abcd")).toBe(false);
  });
});

describe("rate limit", () => {
  beforeEach(() => resetRateLimits());
  it("chặn khi vượt ngưỡng và mở lại sau cửa sổ", () => {
    const t0 = 1_000_000;
    expect(rateLimit("k", 2, 1000, t0).ok).toBe(true);
    expect(rateLimit("k", 2, 1000, t0 + 1).ok).toBe(true);
    const blocked = rateLimit("k", 2, 1000, t0 + 2);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThanOrEqual(1);
    expect(rateLimit("k", 2, 1000, t0 + 1500).ok).toBe(true);
  });
  it("khóa khác nhau độc lập", () => {
    expect(rateLimit("a", 1, 1000, 1).ok).toBe(true);
    expect(rateLimit("b", 1, 1000, 1).ok).toBe(true);
  });
  it("lấy IP từ x-forwarded-for", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "1.2.3.4, 5.6.7.8" }))).toBe("1.2.3.4");
    expect(clientIp(new Headers())).toBe("unknown");
  });
});

describe("chuyển trạng thái phía người bán", () => {
  it("đi đúng thứ tự", () => {
    expect(nextFarmerStatus("pending")?.to).toBe("confirmed");
    expect(nextFarmerStatus("confirmed")?.to).toBe("shipping");
    expect(nextFarmerStatus("shipping")?.to).toBe("completed");
    expect(nextFarmerStatus("completed")).toBeNull();
    expect(nextFarmerStatus("cancelled")).toBeNull();
  });
  it("chỉ hủy được khi chưa kết thúc", () => {
    expect(farmerCanCancel("pending")).toBe(true);
    expect(farmerCanCancel("completed")).toBe(false);
    expect(farmerCanCancel("cancelled")).toBe(false);
  });
});

describe("schema đầu vào", () => {
  it("từ chối trạng thái 'pending' do client gửi", () => {
    expect(orderStatusSchema.safeParse({ itemId: "9f4c0b34-5a8c-4a8e-9a3e-2b1f3c4d5e6f", status: "pending" }).success).toBe(false);
  });
  it("từ chối giá âm/0 và đơn vị lạ", () => {
    const base = { title: "Rơm khô", price: 1000, unit: "kg", stock: 5, imagePaths: [] };
    expect(listingSchema.safeParse({ ...base, price: 0 }).success).toBe(false);
    expect(listingSchema.safeParse({ ...base, unit: "lít" }).success).toBe(false);
  });
  it("checkout không nhận giá hay tổng tiền từ client", () => {
    const shape = Object.keys(checkoutSchema.shape);
    expect(shape).not.toContain("total");
    expect(shape).not.toContain("price");
    expect(shape).not.toContain("subtotal");
  });
});
