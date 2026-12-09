import { describe, it, expect, beforeEach } from "vitest";
import { decideAccess, safeNext, isProtectedPath, allowedRoles } from "@/lib/route-access";
import { rateLimit, resetRateLimits } from "@/lib/rate-limit";
import { registerSchema, loginSchema, resetSchema, checkoutSchema, listingSchema, reviewSchema } from "@/lib/validation";

describe("route-access", () => {
  it("khách vào trang bảo vệ -> /login?next", () => {
    expect(decideAccess({ pathname: "/checkout", loggedIn: false })).toEqual({ type: "redirect", to: "/login?next=%2Fcheckout" });
    expect(decideAccess({ pathname: "/browse", loggedIn: false })).toEqual({ type: "allow" });
  });
  it("buyer không vào /farmer và /admin", () => {
    expect(decideAccess({ pathname: "/farmer/create", loggedIn: true, role: "buyer", emailConfirmed: true })).toEqual({ type: "redirect", to: "/dashboard" });
    expect(decideAccess({ pathname: "/admin/users", loggedIn: true, role: "farmer", emailConfirmed: true })).toEqual({ type: "redirect", to: "/dashboard" });
    expect(decideAccess({ pathname: "/admin", loggedIn: true, role: "admin", emailConfirmed: true })).toEqual({ type: "allow" });
    expect(decideAccess({ pathname: "/farmer/orders", loggedIn: true, role: "farmer", emailConfirmed: true })).toEqual({ type: "allow" });
  });
  it("tài khoản bị khóa luôn bị đưa tới /auth/locked", () => {
    expect(decideAccess({ pathname: "/dashboard", loggedIn: true, locked: true, role: "buyer" })).toEqual({ type: "redirect", to: "/auth/locked" });
    expect(decideAccess({ pathname: "/auth/locked", loggedIn: true, locked: true })).toEqual({ type: "allow" });
  });
  it("chưa xác minh email -> /auth/verify; đã đăng nhập thì rời /login", () => {
    expect(decideAccess({ pathname: "/dashboard", loggedIn: true, emailConfirmed: false, role: "buyer" })).toEqual({ type: "redirect", to: "/auth/verify" });
    expect(decideAccess({ pathname: "/login", loggedIn: true, emailConfirmed: true })).toEqual({ type: "redirect", to: "/dashboard" });
  });
  it("tiền tố bảo vệ không khớp nhầm đường dẫn tương tự", () => {
    expect(isProtectedPath("/profile")).toBe(true);
    expect(isProtectedPath("/profile/orders")).toBe(true);
    expect(isProtectedPath("/profiles")).toBe(false);
    expect(allowedRoles("/administrator")).toBeNull();
  });
  it("safeNext chỉ cho phép đường dẫn nội bộ", () => {
    expect(safeNext("/farmer/orders")).toBe("/farmer/orders");
    expect(safeNext("//evil.com")).toBe("/dashboard");
    expect(safeNext("https://evil.com")).toBe("/dashboard");
    expect(safeNext("/\\evil.com")).toBe("/dashboard");
    expect(safeNext(null)).toBe("/dashboard");
  });
});

describe("rate-limit", () => {
  beforeEach(() => resetRateLimits());
  it("chặn khi vượt ngưỡng và mở lại sau cửa sổ", () => {
    for (let i = 0; i < 3; i++) expect(rateLimit("k", 3, 1000, 1000 + i).ok).toBe(true);
    const r = rateLimit("k", 3, 1000, 1500);
    expect(r.ok).toBe(false);
    expect(r.retryAfterSec).toBeGreaterThan(0);
    expect(rateLimit("k", 3, 1000, 2100).ok).toBe(true);
    expect(rateLimit("khác", 3, 1000, 1500).ok).toBe(true);
  });
});

describe("validation", () => {
  const base = { role: "buyer", fullName: "Nguyễn Văn A", phone: "0901234567", email: " A@Mail.com ", password: "abcdef12", consent: true };
  it("đăng ký hợp lệ chuẩn hóa email", () => {
    const r = registerSchema.safeParse(base);
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.email).toBe("a@mail.com");
  });
  it("từ chối role admin, SĐT sai, mật khẩu yếu, thiếu đồng ý", () => {
    expect(registerSchema.safeParse({ ...base, role: "admin" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, phone: "12345" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, password: "12345678" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, password: "abcdefgh" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, consent: false }).success).toBe(false);
  });
  it("login/reset", () => {
    expect(loginSchema.safeParse({ email: "x", password: "a" }).success).toBe(false);
    expect(resetSchema.safeParse({ password: "abcdef12", confirm: "abcdef13" }).success).toBe(false);
    expect(resetSchema.safeParse({ password: "abcdef12", confirm: "abcdef12" }).success).toBe(true);
  });
  it("checkout: giao hàng cần địa chỉ, nhận tại chỗ thì không; giới hạn số lượng", () => {
    const item = { listingId: "7b0c7a6e-3c1f-4c55-9d6b-0d8c1b7f2a11", quantity: 2 };
    const b = { fullName: "An Binh", phone: "0901234567", address: "", note: "", paymentMethod: "cod", items: [item] };
    expect(checkoutSchema.safeParse({ ...b, deliveryMethod: "ship" }).success).toBe(false);
    expect(checkoutSchema.safeParse({ ...b, deliveryMethod: "pickup" }).success).toBe(true);
    expect(checkoutSchema.safeParse({ ...b, deliveryMethod: "pickup", items: [] }).success).toBe(false);
    expect(checkoutSchema.safeParse({ ...b, deliveryMethod: "pickup", items: [{ ...item, quantity: 0 }] }).success).toBe(false);
  });
  it("tin đăng: giá/tồn kho hợp lệ, tối đa 6 ảnh, đơn vị cho phép", () => {
    const l = { title: "Rơm khô", price: "30000", unit: "bó", stock: "10", imagePaths: [] };
    const r = listingSchema.safeParse(l);
    expect(r.success).toBe(true);
    expect(listingSchema.safeParse({ ...l, price: "-5" }).success).toBe(false);
    expect(listingSchema.safeParse({ ...l, price: "1.5" }).success).toBe(false);
    expect(listingSchema.safeParse({ ...l, unit: "lạng" }).success).toBe(false);
    expect(listingSchema.safeParse({ ...l, imagePaths: Array(7).fill("a/b.jpg") }).success).toBe(false);
  });
  it("đánh giá 1–5", () => {
    const id = "7b0c7a6e-3c1f-4c55-9d6b-0d8c1b7f2a11";
    expect(reviewSchema.safeParse({ orderItemId: id, rating: 5 }).success).toBe(true);
    expect(reviewSchema.safeParse({ orderItemId: id, rating: 6 }).success).toBe(false);
    expect(reviewSchema.safeParse({ orderItemId: id, rating: 0 }).success).toBe(false);
  });
});
