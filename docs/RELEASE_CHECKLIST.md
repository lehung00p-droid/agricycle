# Checklist Phát hành & Go/No-Go (Phase 8)

- **Ứng viên phát hành:** chuỗi Phase 0 → Phase 8 (`main` từ nền `7ee437a` → `731fb98` → Phase 8).
- **Trạng thái thanh toán:** `PAYMENT_PROVIDER=none` (COD-only — tuyệt đối không bật PayOS/VNPay khi chưa qua sandbox & duyệt riêng).
- **Thứ tự Migration:** `27/27` migration SQL cộng thêm (`20260101000000_core.sql` → `20270106000100_phase6_carbon_passport_evidence.sql`), đã áp đầy đủ trên Staging (`dfuvvoyslrpzmekncumo`) và Production (`anawrcyvbzqpmqydnylw`) — **`73/73` bảng bật RLS, `ERROR_COUNT=0`**.
- **Biến môi trường (chỉ tên biến):** xem `.env.example` và `docs/AGRICYCLE_PROGRESS.md`.
- **Gate kiểm tra trước deploy:** `SECRET_PII_SCAN=CLEAN`, `npm run lint`, `npm run typecheck`, `npm run test:sql`, `npm test -- --maxWorkers=1`, clean `npm run build`, `node tests/local-http.cjs`, `npm audit --audit-level=moderate` (`0 vulnerabilities`).
- **Gate sau deploy:** `GET /healthz` (`200`, `x-request-id`), `e2e/public.spec.ts` (`10/10`), `qa0-live-check.mjs` (`24/24` zero overflow, Hoàng Sa & Trường Sa `true`).
