# Từ điển KPI vận hành — AgriCycle

> Chuẩn hóa công thức, tử số/mẫu số, nguồn bảng và quy tắc chống đếm đôi.  
> Cài đặt tham chiếu: `src/modules/commercial/engine.ts` (`computeOperationalKpis`).

## 1. Nguyên tắc bắt buộc
1. **Tách biệt phạm vi dữ liệu (`scope`):** Luôn lọc riêng `pilot`, `demo` hoặc `production`; tuyệt đối không trộn đơn `demo` vào báo cáo `pilot` hoặc `production`.
2. **Chống đếm đôi:** Khử trùng theo `orderId` trước khi cộng GMV, doanh thu và số lượng đơn (cảnh báo `deduplicated_N_orders`).
3. **Không bịa số khi thiếu dữ liệu:** Nếu mẫu số = `0` hoặc thiếu mốc thời gian giao/hẹn, trả **`null` (`unknown`)** kèm cảnh báo (ví dụ `missing_delivery_timestamps`), không ép về `0%` hay `100%`.
4. **Phân biệt doanh thu ước tính & doanh thu thực:** `estimatedRevenueVnd` tính trên snapshot phí kể cả khi miễn phí/chưa thu; `liveRevenueVnd` **chỉ cộng** các bản ghi có `chargedLive = true`.

## 2. Danh mục KPI chuẩn
| KPI | Công thức (tử số / mẫu số) | Nguồn dữ liệu | Ghi chú |
|---|---|---|---|
| `activeBuyerCount` | Số `buyerId` duy nhất có ít nhất 1 đơn không hủy trong `scope` | `orders` | Không tính đơn `cancelled` |
| `activeSellerCount` | Số `sellerId` duy nhất có ít nhất 1 đơn không hủy trong `scope` | `order_items` | Đếm duy nhất theo seller |
| `listingQualityPct` | Tin active đủ `moisture_pct`, `packaging_type`, `region_resolution_status` hợp lệ / tổng tin active | `listings` | Theo dõi xử lý `BUG-005` |
| `qualifiedRfqCount` | Số RFQ có khối lượng, địa điểm và mức giá mục tiêu hợp lệ | `rfq_requests` | Bỏ nháp/hết hạn vô hiệu |
| `conversionRate` | Số RFQ chuyển thành đơn (`converted`) / tổng `qualifiedRfqCount` | `rfq_requests` | `null` nếu mẫu số `0` |
| `fillRate` | `completedOrders` / `totalOrders` | `orders` | Đơn theo `scope`, đã khử trùng |
| `onTimeDeliveryRate` | Đơn hoàn thành có `deliveredAt <= promisedAt` / đơn hoàn thành có đủ cả 2 mốc | `shipments`, `logistics_trips` | `null` nếu `onTimeSampleSize = 0` |
| `repeatBuyerCount` | Số `buyerId` có `>= 2` đơn không hủy trong `scope` | `orders` | — |
| `repeatBuyerRate` | `repeatBuyerCount` / `activeBuyerCount` | `orders` | `null` nếu `activeBuyerCount = 0` |
| `gmvVnd` | Tổng `netTotalVnd` của các đơn `completed` | `orders` | Không cộng đơn hủy |
| `estimatedRevenueVnd` | Tổng `netFeeVnd` trên đơn `completed` | `order_fee_snapshots` | Dùng để mô phỏng mô hình phí |
| `liveRevenueVnd` | Tổng `netFeeVnd` trên đơn `completed` có `chargedLive = true` | `order_fee_snapshots` | Hiện tại bằng **`0 ₫`** (pilot chưa thu thật) |
| `cacVnd` | `marketingSpendVnd` / `activeBuyerCount` | Nhập tay từ chiến dịch | `null` khi chưa có dữ liệu chi phí |
| `contributionMarginVnd` | `liveRevenueVnd` − `directVariableCostVnd` | Đối soát chi phí biến đổi | `null` khi chưa nhập chi phí biến đổi |
| `batchCount` | Số lô `material_batches` không bị thu hồi (`revoked_at is null`) | `material_batches` | Theo phạm vi `org_id` |
| `esgCoverageRate` | `esgCoveredOrders` / `completedOrders` | `carbon_evidence_records` | `null` nếu `completedOrders = 0` |
