# E2E (Playwright)

**Trạng thái: đã viết, CHƯA chạy** – môi trường phát triển không có Supabase local/dev để chạy. Các spec cần:

1. Supabase dev đã áp dụng migrations + `supabase/seed.sql` (tài khoản demo mật khẩu `Demo@12345`: xem seed).
2. `.env.local` trỏ tới dự án đó, `PAYMENT_PROVIDER=mock`.
3. `npx playwright install chromium` rồi `npm run test:e2e`.

Spec chỉ-đọc (`public.spec.ts`) không cần đăng nhập nhưng vẫn cần DB cho danh sách sản phẩm.
