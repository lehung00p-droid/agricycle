# Mô hình thương mại hóa & cấu hình gói — AgriCycle

> Phiên bản chính sách tham chiếu: **`FEE-2027.1-PILOT`**  
> Trạng thái hiện tại: **CHƯA kích hoạt thu phí thật** (`PAYMENT_PROVIDER = none`, `commercial.live_charging_enabled = false`, `commercial.live_billing_enabled = false`).

## 1. Cấu trúc phí giao dịch (phiên bản hóa & snapshot)
- Dữ liệu cấu hình lưu trong bảng `public.commercial_fee_configs` và cố định theo từng đơn trong `public.order_fee_snapshots` (khóa duy nhất `(order_id, fee_config_id)` để chống đếm đôi).
- Công thức chuẩn triển khai tại `src/modules/commercial/engine.ts` (`calculateCommercialFee`):
  - `netGrossVnd = max(0, grossVnd - min(grossVnd, refundedVnd))`
  - `calculatedFeeVnd = round(netGrossVnd * rateBps / 10000)`
  - `waivedVnd = round(calculatedFeeVnd * waiverPct / 100)`
  - `netFeeVnd = max(0, calculatedFeeVnd - waivedVnd)`
  - `chargedLive = liveChargingEnabled && netFeeVnd > 0`
- **Cấu hình mặc định đã seed trong DB (`FEE-2027.1-PILOT`):**
  - `fee_type`: `platform_commission`
  - `rate_bps`: `200` (tương đương **2,00%** tham chiếu)
  - `payer`: `seller` (phải hiển thị minh bạch trước khi xác nhận giao dịch nếu mở thu phí)
  - `waiver_pct`: `100` (miễn 100% trong giai đoạn pilot)
  - `live_charging_enabled`: `false`
- **Ví dụ kiểm thử (fixture `QA-09-03`):**
  - GMV `1.000.000 ₫`, tỷ lệ `2%`, không ưu đãi → `calculatedFeeVnd = 20.000 ₫`, `chargedLive = false`.
  - Áp ưu đãi pilot `100%` → `waivedVnd = 20.000 ₫`, `netFeeVnd = 0 ₫`.
  - Hoàn một phần `250.000 ₫` → `netGrossVnd = 750.000 ₫`, phí tính lại còn `15.000 ₫`.

## 2. Nguồn doanh thu dự kiến & gói thuê bao SaaS (`public.subscription_plans`)
| Mã gói | Tên gói | Giá tháng (Pilot) | Thành viên tối đa | API key tối đa | Quota API/ngày | Xuất ESG & CSV | `live_billing_enabled` |
|---|---|---|---|---|---|---|---|
| `free` | Gói Miễn phí (Hộ dân / Thử nghiệm) | `0 ₫` | `5` | `0` | `0` | Không | `false` |
| `coop_pro` | Gói Hợp tác xã (Pilot) | `0 ₫` | `25` | `2` | `1.000` | Có | `false` |
| `enterprise` | Gói Doanh nghiệp (Tùy chỉnh) | `0 ₫` | `200` | `10` | `10.000` | Có | `false` |

### Quy tắc kiểm soát quyền (Entitlement) phía server
- Kiểm tra bằng RPC `public.check_org_entitlement(p_org_id, p_feature)` (không tin cờ phía client).
- Khi gói `trial` hết hạn (`trial_ends_at < now()`), hết chu kỳ (`current_period_end < now()`), hoặc bị `expired`/`downgraded`:
  - Tự động hạ quyền hiệu lực về gói `free` (`allowed = false` cho `api_access`, `esg_export`, `bulk_csv`).
  - **Không xóa dữ liệu lịch sử** của tổ chức (thành viên, đơn hàng, lịch sử API key đã cấp vẫn được bảo toàn để tra cứu/kiểm toán).
- Cấp phát API key qua `public.issue_org_api_key` (chỉ lưu **SHA-256 `key_hash`**, có `key_prefix`, `scopes`, `daily_quota`, giới hạn số key theo gói) và thu hồi qua `public.revoke_org_api_key`.

## 3. Lưu ý thuế, hóa đơn & điều kiện kích hoạt thu phí
- **Chưa xuất hóa đơn VAT điện tử tự động.** Trước khi bật `live_charging_enabled` hoặc `live_billing_enabled`, chủ dự án cần:
  1. Xác nhận tư cách pháp nhân, mã số thuế và nghĩa vụ thuế GTGT/TNDN với chuyên gia kế toán/luật sư Việt Nam.
  2. Hoàn tất tích hợp thanh toán online (PayOS Sandbox → kiểm thử đối soát → phê duyệt riêng).
  3. Phê duyệt chính thức phiên bản biểu phí mới và thông báo trước cho người bán/tổ chức.
