# Vận hành AgriCycle (Operations — Đồng bộ Phase 8)

> Cập nhật: **2027-01-01** · Live Production: `https://agricycle-vn.vercel.app/` · Chế độ thanh toán: **COD-only (`PAYMENT_PROVIDER=none`)**.

- **Supabase Production:** `anawrcyvbzqpmqydnylw` (`27/27` migration SQL, `73/73` bảng bật RLS, `0` lỗi security advisor).
- **Supabase Staging:** `dfuvvoyslrpzmekncumo` (`27/27` migration SQL, `73/73` bảng bật RLS).
- **Tài liệu chi tiết:**
  - Tiến độ chương trình: `docs/AGRICYCLE_PROGRESS.md`
  - Checklist phát hành: `docs/RELEASE_CHECKLIST.md`
  - Xử lý sự cố: `docs/INCIDENT_RUNBOOK.md`
  - Rollback & khôi phục: `docs/ROLLBACK_PLAN.md`
  - Báo cáo kiểm thử & hiệu năng: `docs/TEST_REPORT.md`, `docs/PERFORMANCE_REPORT.md`
- **Biến môi trường (chỉ tên):** xem `.env.example`.
- **Giám sát lỗi tập trung (tùy chọn):** biến `NEXT_PUBLIC_SENTRY_DSN` đã được giữ chỗ trong cấu hình; bật khi sẵn sàng nhận cảnh báo Sentry.
