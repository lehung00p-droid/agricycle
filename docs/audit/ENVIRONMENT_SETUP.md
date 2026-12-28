# Cấu hình local

Windows, Node 24.24.0, npm 10.9.4. npm ci --ignore-scripts --no-audit --no-fund, npm run test -- --maxWorkers=2, npm run typecheck, npm run lint, npm run build. Cấu hình thử không sử dụng dữ liệu Supabase.

```
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54329
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=placeholder-key-for-build
NEXT_PUBLIC_SITE_URL=http://localhost:3000
PAYMENT_PROVIDER=none
NEXT_TELEMETRY_DISABLED=1
```

Bản chạy UI riêng dùng 127.0.0.1:3487. Không dùng các giá trị giả này để kiểm tra đăng nhập. Đọc .env.example và docs/OPERATIONS.md của dự án để cấu hình môi trường thử thật.