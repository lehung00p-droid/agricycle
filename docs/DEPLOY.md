# Triển khai

Mọi bước dưới đây **làm thủ công** – mã nguồn không tự thao tác lên Supabase/Vercel thật.

## 1. Supabase

1. Tạo dự án. Chạy lần lượt `supabase/migrations/*.sql` trong SQL Editor (hoặc `supabase db push` với CLI đã link).
2. **Không** chạy `supabase/seed.sql` trên production (chứa người dùng demo với mật khẩu công khai). Chỉ chạy phần `insert into public.categories` nếu cần danh mục ban đầu.
3. Storage: migration đã tạo bucket `listings` (5 MB) và `avatars` (2 MB) kèm policy. Kiểm tra trong Dashboard là bucket **public**.
4. Auth → Providers → Email: bật **Confirm email**; cấu hình **SMTP** riêng (SMTP mặc định bị giới hạn rất thấp); đặt Site URL và Redirect URLs gồm `https://<domain>/auth/callback`.
5. Google (tùy chọn): bật provider, đặt `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED=true`. Người đăng ký Google mặc định là *buyer*.
6. Realtime: migration đã thêm `notifications` vào publication.

## 2. Quản trị viên đầu tiên

Đăng ký tài khoản bình thường, rồi chạy trong SQL Editor (thay email):

```sql
update public.users set role = 'admin'
where id = (select id from auth.users where email = 'ban@example.com');
```

## 3. Biến môi trường (Vercel → Settings → Environment Variables)

Xem `.env.example`. Bắt buộc: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (hoặc `..._ANON_KEY`), `SUPABASE_SERVICE_ROLE_KEY` (**chỉ server**, không đặt `NEXT_PUBLIC_`), `NEXT_PUBLIC_SITE_URL`.
Tùy chọn: `RESEND_API_KEY`+`EMAIL_FROM`; `PAYMENT_PROVIDER` (`mock` bị tắt ở production) + khóa PayOS + `PAYMENT_WEBHOOK_SECRET`; `NEXT_PUBLIC_SENTRY_DSN` (chưa cài SDK Sentry – xem REVIEW.md).

## 4. Vercel

Import repo, framework Next.js, build `npm run build`, install `npm install --legacy-peer-deps`. Gắn domain, bật HTTPS. Webhook thanh toán: `https://<domain>/api/payments/webhook/<provider>`. Kiểm tra `https://<domain>/healthz` trả `{"ok":true}`.

## 5. Trước khi mở cho người dùng thật

- Luật sư rà `/terms`, `/privacy`; điền thông tin liên hệ pháp nhân.
- Chuyên gia môi trường xác nhận hệ số CO₂e.
- Thử PayOS bằng sandbox thật (code chưa được kiểm chứng với sandbox).
- Rate limit hiện theo instance; nếu chạy nhiều instance, thay bằng Redis/Upstash.
- Kiểm tra chống bán vượt tồn kho với tải đồng thời thật (PGlite không mô phỏng được).
