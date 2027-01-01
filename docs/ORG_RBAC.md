# Phân quyền tổ chức / HTX (RBAC) & Xác minh pháp nhân — AgriCycle (Phase 3)

> Cập nhật: **2027-01-01**.

| Vai trò | Phạm vi chính |
|---|---|
| `owner` | Toàn quyền tổ chức, mời/thu hồi thành viên, duyệt kế hoạch vượt ngưỡng ngân sách, nộp hồ sơ xác minh riêng tư |
| `admin` | Quản lý thành viên, hồ sơ, duyệt kế hoạch vượt ngưỡng, nộp hồ sơ xác minh |
| `procurement_manager` | Lập/cập nhật kế hoạch nháp, duyệt kế hoạch dưới ngưỡng, tạo hợp đồng & lịch giao, tạo/duyệt RFQ |
| `sales_manager` | Đăng tin & nhập CSV hàng loạt (tối đa 50 dòng, chống trùng lặp) |
| `finance_viewer` | Xem nhật ký hoạt động tổ chức (chỉ đọc) |
| `logistics_operator` / `member` | Tham gia vận hành trong phạm vi tổ chức |

- **Cô lập tài liệu xác minh (`org_verification_submissions`):** Chỉ `owner`/`admin` của chính tổ chức đó và system `admin` đọc được `document_refs`. Công chúng chỉ nhìn thấy badge `verification_status` và `verification_expires_at`.
- **Uy tín (`get_supplier_trust_score`):** Không bịa điểm mặc định — trả `sufficient_data: false` khi `< 3` đơn hoàn thành.
