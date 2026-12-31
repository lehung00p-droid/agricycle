# AgriCycle – Chợ phụ phẩm nông nghiệp

Sàn thương mại nhiều người dùng cho phụ phẩm nông nghiệp (rơm rạ, trấu, bã cà phê, vỏ trái cây…). Nông dân đăng bán, người mua đặt hàng, hệ thống ước tính CO₂e giảm được và xếp hạng.

**Công nghệ:** Next.js 15 (App Router) · React 19 · Supabase (Postgres, Auth, Storage, Realtime) · Tailwind v4 · TypeScript · Vitest (PGlite chạy thẳng migration) · Playwright.

## Chạy local

```powershell
npm install --legacy-peer-deps
Copy-Item .env.example .env.local   # điền khóa Supabase của dự án DEV
npm run dev
```

Áp dụng `supabase/migrations/*.sql` (theo thứ tự tên) rồi `supabase/seed.sql` (chỉ dev) vào dự án Supabase dev. Chi tiết: [docs/DEPLOY.md](docs/DEPLOY.md).

## Kiểm tra

| Lệnh | Việc |
|---|---|
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript |
| `npm test` | Unit + SQL (RLS, RPC, bảng xếp hạng) trên PGlite |
| `npm run build` | Build production |
| `npm run test:e2e` | Playwright (cần Supabase thật/local, xem `e2e/README.md`) |

## Tài liệu

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) – kiến trúc, luồng đặt hàng, mô hình quyền
- [docs/DECISIONS.md](docs/DECISIONS.md) – các quyết định thiết kế
- [docs/CARBON_METHODOLOGY.md](docs/CARBON_METHODOLOGY.md) – cách tính CO₂e, chống gian lận
- [docs/DEPLOY.md](docs/DEPLOY.md) – triển khai và các bước thủ công
- [docs/REVIEW.md](docs/REVIEW.md) – rà soát bảo mật/hiệu năng, hạn chế đã biết

## Nguyên tắc bảo mật

Ghi vào đơn hàng, sổ carbon, đánh giá chỉ qua hàm Postgres `SECURITY DEFINER`; mọi bảng bật RLS; không tin giá/tổng tiền/vai trò/hệ số do client gửi; khóa `service_role` chỉ dùng phía máy chủ.
