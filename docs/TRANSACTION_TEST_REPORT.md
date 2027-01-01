# Báo cáo kiểm thử giao dịch — AgriCycle (Phase 2)

> Ngày kiểm thử: **2027-01-01** · Bộ test: `tests/sql/phase2-transactions-disputes.test.ts` + toàn bộ regression suite.

## 1. Các kịch bản đã kiểm chứng (`QA-02-01` → `QA-02-07`)

| Mã ca | Kịch bản | Kết quả kỳ vọng | Trạng thái |
|---|---|---|---|
| `QA-02-01` | State machine `pending -> completed`, người bán khác cập nhật | Chặn (`INVALID_TRANSITION`, `FORBIDDEN`), ghi lịch sử hợp lệ | **PASS** (PGlite) |
| `QA-02-02` | `100 kg` giá `4.000đ`, MOQ `10` (thử `9`, `70`, `70`, `101`, đổi giá sau đặt) | Chặn `9` & `101`, chỉ 1 buyer mua được `70 kg`, snapshot giữ `4.000đ` | **PASS** (PGlite) |
| `QA-02-03` | `25 kg × 4.000 + 15.000 ship`, đơn nhiều seller, retry cùng idempotency key | Tổng `115.000đ`, tách `2` `cod_settlements`, retry không trừ kho 2 lần | **PASS** (PGlite) |
| `QA-02-04` | Đặt `100 kg`, giao `80 kg`, yêu cầu sửa, nhận `70 kg` (từ chối `10 kg`) | `payable = 280.000đ`, CO₂e tỷ lệ `0.7x` ghi 1 lần/bên, hoàn kho `30 kg` 1 lần | **PASS** (PGlite) |
| `QA-02-05` | COD thu thiếu (`90.000/100.000`), non-admin bị chặn, admin điều chỉnh + audit | `discrepancy = -10.000đ`, ghi `admin_audit_logs` | **PASS** (PGlite) |
| `QA-02-06` | Mở khiếu nại, cách ly seller khác, admin xử lý, review trước/lặp | RLS chặn seller khác, review sai bị từ chối (`NOT_COMPLETED`, `ALREADY_REVIEWED`) | **PASS** (PGlite) |
| `QA-02-07` | Chống hoàn kho trùng giữa seller và admin, chống đếm đôi carbon | `RETURN_ALREADY_CONFIRMED`, `NO_PENDING_RETURN`, đúng `2` dòng `carbon_ledger` | **PASS** (PGlite) |

> **Thanh toán online sandbox:** chưa kiểm chứng do giữ `PAYMENT_PROVIDER=none` (COD-only) theo chính sách hiện hành.
