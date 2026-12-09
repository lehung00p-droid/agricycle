# Rà soát bảo mật và hiệu năng (tự đánh giá)

Phạm vi: toàn bộ mã đến GĐ8. Đây là tự rà soát, **không thay thế** kiểm thử xâm nhập độc lập.

## Đã kiểm chứng bằng test chạy thật (PGlite chạy đúng các migration)

- RLS: người mua không đọc đơn người khác; không sửa `role`, `is_locked`; không ghi trực tiếp orders/order_items/carbon_ledger/reviews.
- `place_order`: giá/tổng/phí ship tính ở DB; hết hàng → rollback toàn bộ; tự mua bị chặn; tài khoản khóa bị chặn.
- Chuyển trạng thái: sai thứ tự bị từ chối; hủy hoàn kho; đơn online chưa trả tiền không xác nhận được.
- Carbon: ghi một lần khi hoàn thành, giới hạn theo cặp/ngày, đảo dòng khi admin hủy; bảng xếp hạng đúng biên múi giờ VN, tuần từ thứ Hai.
- Unit: schema zod, chữ ký HMAC, rate limit, route access, `calcCo2e`, giỏ hàng.

## Chưa kiểm chứng được (và lý do)

| Hạng mục | Lý do | Rủi ro |
|---|---|---|
| Mua đồng thời cùng hàng tồn | PGlite một kết nối | Thiết kế dùng `SELECT … FOR UPDATE` theo thứ tự id; cần test tải thật trên Postgres |
| E2E trình duyệt (`e2e/`) | Không có Supabase dev | Spec đã viết, chưa chạy |
| PayOS với sandbox thật | Không có khóa | Code best-effort; VNPay chưa cài |
| Gửi email Resend thật | Không có khóa | Mặc định chỉ ghi log |
| Auth thật (email xác minh, Google) | Cần dự án Supabase | Luồng đã code, chưa chạy trên Supabase thật |

## Bảo mật – kết quả

- **Bí mật:** `git grep` không thấy khóa/JWT trong repo; `.env.local` không được commit; `service_role` chỉ import ở mã server (`supabase/admin.ts`, `server-only`).
- **Tin client:** checkout chỉ nhận id + số lượng; giá, phí ship, tổng, hệ số CO₂e, `farmer_id` do DB tính.
- **Open redirect:** `safeNext` chặn URL ngoài; link thông báo chỉ nhận đường dẫn nội bộ.
- **Webhook:** xác thực chữ ký (so sánh hằng thời gian) và khớp số tiền trước khi `mark_order_paid`.
- **Header:** CSP, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, HSTS (production).
- **Hạn chế CSP:** còn `'unsafe-inline'` cho script (Next.js cần nonce nếu muốn siết; chưa làm).
- **Rate limit:** in-memory theo instance – nhiều instance/serverless sẽ lỏng hơn dự kiến → dùng Redis/Upstash khi lên production.
- **PII:** người bán thấy tên/SĐT/địa chỉ người mua của đơn mình (cần để giao hàng; đã nêu trong chính sách bảo mật). Bảng xếp hạng chỉ lộ tên hiển thị, có tùy chọn ẩn danh.
- **Upload ảnh:** kiểm tra đường dẫn thuộc thư mục của chính người dùng, giới hạn kích thước/loại ở bucket.

## Lỗi/hạn chế mở

1. Người đăng ký bằng Google mặc định là *buyer*, chưa có cách tự đổi sang *farmer*.
2. `/browse/<id sai>` trả HTTP 200 (do streaming + `loading.tsx`) thay vì 404 – nội dung vẫn là trang not-found.
3. Chưa có chat người mua–người bán (hạng mục tùy chọn).
4. Chưa cài Sentry SDK (giữ ít dependency); biến `NEXT_PUBLIC_SENTRY_DSN` chỉ là chỗ dành sẵn.
5. Chống gian lận theo thiết bị/địa chỉ chưa có (không có dữ liệu).
6. Hệ số CO₂e là giá trị tham khảo chưa được chuyên gia xác nhận.

## Hiệu năng

- Index: trigram (GIN) cho `search_text`, `(status, created_at)` cho listing, `(user_id, party, created_at)` và `(party, created_at) include (user_id, co2e_kg)` cho bảng xếp hạng.
- Trang chủ cache `revalidate = 300`; sitemap/phương pháp tính cache theo giờ; danh sách phân trang 10–15 mục.
- First Load JS ≈ 87–145 kB/trang (xem `npm run build`). Ảnh qua `next/image`, nén phía client trước khi upload.
- Chưa đo Lighthouse/tải thật (không có môi trường chạy).
