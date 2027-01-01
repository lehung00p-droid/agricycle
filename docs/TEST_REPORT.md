# Báo cáo Kiểm thử Tổng hợp (Phase 8)

> Ngày cập nhật: **2027-01-01** · Stack: Next.js `15.5.31`, React `19.2.9`, TypeScript, Tailwind `4`, Vitest `5.1.2`, PGlite, Playwright.

- **Unit + SQL (cục bộ):** `46/46` file (`236/236` ca PASS tại Phase 7; cộng thêm bộ kiểm tra restore & observability ở Phase 8).
- **Clean build:** `57/57` route sạch, `local-http.cjs` **`8/8 PASS`**.
- **Bảo mật dependency:** `npm audit --audit-level=moderate` → **`0 vulnerabilities`**.
- **Live Read-Only (`https://agricycle-vn.vercel.app/`):**
  - `e2e/public.spec.ts`: **`10/10 PASS`** (desktop + mobile).
  - `qa0-live-check.mjs`: **`24/24 HTTP 200`**, **`24/24` zero overflow** (`BUG-014` đã đóng), `0` console/page/network errors, **Quần đảo Hoàng Sa (Việt Nam)** & **Quần đảo Trường Sa (Việt Nam)** hiển thị đủ trên 3 route bản đồ.
- **Phạm vi CHƯA xác minh (ghi rõ, không giả báo PASS):**
  - Thanh toán PayOS Sandbox thật (`PAYMENT_PROVIDER=none`, COD-only).
  - Email giao dịch Resend / Custom SMTP trên `/forgot-password` (cần chủ dự án kiểm tra Dashboard Supabase).
  - Đăng nhập Google OAuth (`NEXT_PUBLIC_GOOGLE_AUTH_ENABLED=false`).
