# Kiến trúc

## Tổng quan

```
Trình duyệt ── Next.js (RSC + Server Actions + Route Handlers) ── Supabase
   │                 │  middleware: refresh phiên, chặn route theo vai trò, rate limit
   └─ anon/auth key ─┴─ createClient() (cookie, RLS)   |  admin client (service_role, chỉ webhook/xóa TK/email)
```

- **Server Components** đọc dữ liệu qua client có phiên người dùng → RLS luôn áp dụng.
- **Server Actions** (`actions.ts` cạnh từng route) kiểm tra đầu vào bằng zod, rồi gọi RPC; trả `ActionResult` với thông báo tiếng Việt.
- **Route Handlers**: `/api/payments/webhook/[provider]`, `/auth/callback`, `/auth/signout`, `/healthz`.

## Dữ liệu

Bảng: `users`, `categories`, `settings`, `listings`, `listing_images`, `addresses`, `orders`, `order_items`, `order_status_history`, `carbon_ledger`, `notifications`, `reviews`, `reports`. Migration trong `supabase/migrations/`.

Trạng thái nằm ở `order_items`; `orders.status` được suy ra: tất cả hủy → cancelled; tất cả xong và ≥1 hoàn thành → completed; có shipping/completed → shipping; có confirmed → confirmed; còn lại pending.

## Luồng đặt hàng

1. Client gửi `{listingId, quantity}` + địa chỉ + phương thức thanh toán (không gửi giá/tổng).
2. RPC `place_order` khóa dòng listing (`FOR UPDATE`, theo id), kiểm tồn kho, tính giá/phí ship từ DB, trừ kho, tạo order + items. Một transaction.
3. COD: người bán xác nhận ngay. Online: chỉ xác nhận được sau `mark_order_paid` (webhook đã xác thực chữ ký + khớp số tiền, chỉ service_role gọi).
4. `update_order_item_status` (người bán/mua/admin theo quyền) → trigger kiểm tra chuyển trạng thái hợp lệ, hoàn kho khi hủy, ghi lịch sử, thông báo.
5. Khi `completed`: ghi `carbon_ledger` cho người mua và người bán (một lần, có chống gian lận). Admin hủy đơn đã hoàn thành → ghi dòng `reverse` âm.

## Phân quyền

RLS trên mọi bảng; cột `users` chỉ được sửa `full_name, phone, avatar_url, hide_on_leaderboard`. Vai trò `admin` chỉ cấp bằng SQL thủ công. Middleware chỉ là lớp UX; ranh giới an ninh là RLS + RPC.

## Thanh toán

Trừu tượng `PaymentProvider` (`src/lib/payments`): `mock` (HMAC, dùng dev/demo), `payos` (chưa thử với sandbox thật), `vnpay` (chưa cài). Mọi cổng đi qua cùng `processPaymentWebhook`.

## Hạn chế đã biết

Rate limit trong bộ nhớ theo instance (xem REVIEW.md); chưa có chat realtime; thông báo email chỉ gửi khi có `RESEND_API_KEY`.
