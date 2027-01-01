# Báo cáo Kiểm toán ESG & Bằng chứng (Phase 6)

- Bảng bằng chứng: `public.carbon_evidence_records` (`self_declared | pending | verified | rejected`) + `public.carbon_evidence_audit` (bất biến `AUDIT_LOG_IMMUTABLE`).
- Khi người dùng nộp bằng chứng mới, luôn khởi tạo ở `self_declared` (không cho phép tự gắn `verified`).
- Khi sửa bằng chứng đã duyệt (`amend_carbon_evidence`), hệ thống tăng `version`, lưu bản chụp cũ vào `carbon_evidence_audit` và đặt lại `verification_status = 'pending'`.
- Gói kiểm toán `buildEsgAuditBundle()` luôn gắn `verified_carbon_credit: false` và `iso_assured: false`, xuất kèm phương pháp, bằng chứng và CSV chống formula injection.
