# Tiến độ và bàn giao

- Phase 0 đã kiểm tra commit 18a5563. Bản gốc không thay đổi. Test có sẵn đạt. Chưa xác nhận các luồng staging. Không có migration mới cần rollback.
- Phase 1 ưu tiên A01 và A02, sau đó A03–A07, A09. Tạo test đặt lại cùng mã chỉ có 1 đơn, lấy tổng checkout khớp SQL ở ngưỡng, CSV sai không công khai, ảnh lớn phục hồi được. Demo thử COD đã đăng nhập hai vai trò trước khi quyết định.
- Phase 2 xử lý A08, chạy RFQ nhiều nguồn, cân và xác nhận lượng thực nhận, phân bổ cước và vận đơn.
- Phase 3 đo AI với ảnh địa phương, tách giá niêm yết và thực giao, chỉ thêm giọng nói khi có thời gian.
- Phase 4 kiểm tra nguồn hệ số carbon, dữ liệu QR và quyền báo cáo. Chưa ưu tiên thanh toán trực tuyến hoặc phát hành ứng dụng riêng.

## Trước khi triển khai
Dùng DB thử có cấu hình riêng, áp 17 migration theo thứ tự, tạo hai người dùng và hai tổ chức thử. Xem e2e/README.md và docs/OPERATIONS.md trong repo. Tắt gửi thật và giữ PAYMENT_PROVIDER=none. Chạy e2e/public.spec.ts và flows.spec.ts cùng kiểm tra đồng thời trên PostgreSQL riêng. Đối chiếu số đơn, lượng tồn, sổ tiền và CO₂e. Kiểm tra sao lưu, phục hồi và quay lui trước khi cân nhắc thay đổi production. Không dùng tài khoản thật trong test.
