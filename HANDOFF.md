# HANDOFF – AgriCycle

Nguồn nhiệm vụ: `PROMPT_BUILD_APP.md` (GĐ1–GĐ9). Mỗi giai đoạn = 1 commit tiếng Việt không dấu.

## Lệnh
```
npm run lint && npm run typecheck && npm run build
npm test            # Vitest: unit + SQL (PGlite, chạy migration thật)
npm run test:e2e    # Playwright (cần Supabase thật/local + biến môi trường, xem docs/DEPLOY.md)
```
Không có Docker / Supabase CLI trên máy dev này: test SQL chạy bằng PGlite (Postgres WASM) với phần giả lập auth/storage ở `tests/sql/harness.ts`.

## Tiến độ
- [x] GĐ1 Nền tảng dữ liệu & bảo mật (migrations, RLS, RPC, seed, test SQL)
- [ ] GĐ2 Xác thực & phân quyền
- [ ] GĐ3 Chợ & tin đăng
- [ ] GĐ4 Giỏ, checkout, đơn hàng
- [ ] GĐ5 Quản lý đơn nông dân
- [ ] GĐ6 Carbon & bảng xếp hạng (UI)
- [ ] GĐ7 Thông báo, đánh giá, admin
- [ ] GĐ8 Hoàn thiện sản xuất
- [ ] GĐ9 Kiểm thử & rà soát

## Ghi chú
- Cấu trúc migration: `supabase/migrations/2026010100NN00_*.sql` (core → marketplace → rls → functions). `supabase/seed.sql` có người dùng demo (mật khẩu `Demo@12345`, chỉ dev).
- Ghi vào orders/order_items/carbon_ledger/reviews CHỈ qua RPC `place_order`, `update_order_item_status`, `cancel_order`, `submit_review`.
- Chưa làm / hạn chế: xem `docs/DECISIONS.md`.

## GĐ4 xong
Giỏ, checkout (RPC place_order), thanh toán mock/payos webhook, đơn hàng người mua, /profile. Tiếp: GĐ5 đơn nông dân + dashboard.

## GĐ5 xong
Farmer orders theo order_item (RPC update_order_item_status), dashboard theo vai trò.

## GĐ6 xong
Trang chủ, /leaderboard, /phuong-phap-tinh.

## GĐ7 xong
Thông báo, admin (người dùng, tin, báo cáo, danh mục/hệ số), đánh giá trong chi tiết đơn. Chat realtime: CHƯA làm (ưu tiên thấp).

## GĐ8 xong
PWA manifest+icon, sitemap, robots, /healthz, security headers+CSP, terms/privacy, README, docs. Sentry SDK chưa cài (giữ gọn dependency).

## GĐ9 xong
Unit test bổ sung, e2e specs (chưa chạy), CI, docs/REVIEW.md. Toàn bộ GĐ1-9 hoàn tất; việc còn lại là các bước thủ công trong docs/DEPLOY.md.
