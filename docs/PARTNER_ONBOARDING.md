# Quy trình Onboarding đối tác, hỗ trợ SLA & truyền thông trung thực

> Áp dụng cho HTX, doanh nghiệp thu mua, nhà cung cấp và đối tác vận tải trên AgriCycle.

## 1. Quy trình Onboarding tổ chức / HTX
1. **Tạo tài khoản & hồ sơ tổ chức:** Đăng ký tài khoản cá nhân → `/organizations/new` → chọn đúng loại hình (`cooperative`, `agribusiness`, `processing_plant`, `buyer_enterprise`, `supplier_enterprise`, `logistics_partner`).
2. **Xác minh tổ chức:** Gửi hồ sơ qua `org_verification_submissions` tại `/organizations/[slug]`. Admin duyệt tại `/admin/organizations` (chỉ admin có quyền đổi `verification_status`, mọi thao tác ghi `admin_audit_logs`).
3. **Phân quyền nhóm (RBAC):** Mời thành viên qua token băm SHA-256 với vai trò rõ (`admin`, `sales_manager`, `procurement_manager`, `logistics_operator`, `finance_viewer`, `member`).
4. **Nhập danh mục hàng loạt (CSV):** Chủ/sales_manager dùng công cụ CSV Import (giới hạn 50 dòng/lần, kiểm Zod, xem trước lỗi từng dòng, không tự mở công khai dòng sai dữ liệu).
5. **Checklist chất lượng tin đăng:** Khai báo loại phụ phẩm, số lượng & đơn vị gốc, MOQ, độ ẩm tự khai (*chưa kiểm định*), hình thức đóng gói, thời gian thu hoạch, vùng theo 34 tỉnh/thành (`NQ-202-2025-QH15`), và tách rõ vùng công khai khỏi điểm lấy hàng riêng tư.

## 2. Hỗ trợ người dùng, Ticket SLA & Escalation (`public.support_tickets`)
- Tạo yêu cầu qua RPC `public.create_support_ticket(p_category, p_subject, p_description, p_priority, p_org_id)`:
  - Cách ly RLS chặt: chỉ người tạo, người được giao, thành viên cùng `org_id`, hoặc `admin` mới đọc được ticket.
  - Cam kết hạn phản hồi (`sla_due_at`): **`urgent` = 4 giờ**, **`high` = 12 giờ**, **`normal` = 48 giờ**, **`low` = 72 giờ**.
- Xử lý và leo thang qua RPC `public.update_support_ticket_status` (chỉ `admin`):
  - Giao người phụ trách, cập nhật trạng thái (`triaged`, `in_progress`, `waiting_user`, `resolved`, `closed`).
  - Đặt cờ `p_escalate = true` để ghi dấu `escalated_at` và bắn nhật ký `support_ticket.escalated` vào `public.admin_audit_logs`.

## 3. Câu hỏi thường gặp (FAQ) cơ bản
- **AgriCycle đã thu phí chưa?** Chưa. Hiện tại hệ thống chạy chế độ COD-only (`PAYMENT_PROVIDER = none`, `live_charging_enabled = false`, `live_billing_enabled = false`).
- **Kết quả phân tích ảnh AI có phải chứng nhận chất lượng không?** Không. Mọi kết quả AI đều gắn nhãn `verified: false` (*chỉ mang tính tham khảo, cần đối chiếu thực tế*).
- **Số liệu CO₂e có phải tín chỉ carbon quốc tế không?** Không. Đây là ước tính nội bộ tham khảo (`AGC-CO2E-2026.1`); chỉ khi có đủ bằng chứng giao nhận/vận đơn mới tính chỉ tiêu ròng.
- **Vị trí trên bản đồ có lộ địa chỉ nhà dân không?** Không. Điểm lấy hàng chính xác được bảo vệ riêng tư ở `pickup_locations`, còn chợ công khai chỉ hiển thị khu vực làm tròn. Bản đồ luôn bảo toàn `VIETNAM_MAX_BOUNDS` và nhãn **Quần đảo Hoàng Sa (Việt Nam)**, **Quần đảo Trường Sa (Việt Nam)**.

## 4. Nguyên tắc tài liệu bán hàng / case study (yêu cầu 9.6)
- Chỉ mô tả các chức năng có bằng chứng **Đạt** trong `docs/FEATURE_MATRIX.md`.
- **Không** nêu tên đối tác chưa ký thỏa thuận, **không** đưa doanh thu giả hay chứng thực khách hàng chưa được đồng ý bằng văn bản.
- Khi liên hệ hợp tác/pilot, ghi rõ đây là giai đoạn thử nghiệm cộng đồng & học thuật và chuyển tiếp tới kênh admin/ticket kiểm soát được.
