# Báo cáo Accessibility & SEO (Phase 7)

- **Landmarks & Keyboard:** Có skip link (`#main`), `role="region"` cho bảng cuộn ngang có `tabIndex={0}`, `role="status"` + `aria-live="polite"` trên thanh trạng thái ngoại tuyến, hỗ trợ `prefers-reduced-motion: reduce`.
- **SEO & Private `noindex`:** `src/app/admin/layout.tsx` đặt `robots: { index: false, follow: false }`; `src/app/robots.ts` chặn crawler vào `/api/`, `/admin`, `/checkout`, `/cart`, `/profile`, `/dashboard`, `/farmer`, `/rfq`, `/messages`, `/notifications`, `/payment`, `/auth`.
- **Bản đồ & chủ quyền:** Bảo toàn `VIETNAM_MAX_BOUNDS` và nhãn **Quần đảo Hoàng Sa (Việt Nam)** & **Quần đảo Trường Sa (Việt Nam)** ở cả desktop và mobile.
