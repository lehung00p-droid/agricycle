# Kế hoạch Pilot — Cụm rơm rạ & phụ phẩm xoài Cam Lâm (Khánh Hòa)

> Phiên bản: **2027.1-draft** · Cờ tính năng: `pilot.cam_lam_straw_enabled = true`  
> Trạng thái: **Kế hoạch sẵn sàng — CHƯA ký kết đối tác thực địa**, **KHÔNG ghi nhận doanh thu hay chứng thực giả**.

## 1. Phạm vi pilot nhỏ gọn & thực tế
- **Địa bàn:** Cam Lâm và các xã lân cận trong tỉnh Khánh Hòa (sử dụng danh mục 34 tỉnh/thành sau sáp nhập theo `NQ-202-2025-QH15`).
- **Loại phụ phẩm ưu tiên:** Rơm rạ khô sau vụ lúa, cành tỉa xoài, vỏ/phụ phẩm xoài, vỏ dừa và phân chuồng quy mô hộ nhỏ (**20 kg – 500 kg/lô**).
- **Quy mô gom đề xuất:** 2–4 hộ lân cận trong bán kính **2–10 km**, gom đạt **100 kg – 500 kg/chuyến** bằng xe máy chở hàng, xe ba gác hoặc xe tải nhỏ dưới 500 kg.
- **Thanh toán pilot:** **Chỉ COD (tiền mặt khi nhận hàng)** — giữ nguyên `PAYMENT_PROVIDER = none`, `live_charging_enabled = false`, `live_billing_enabled = false`.

## 2. Vai trò, owner và phụ thuộc đối tác
| Vai trò | Owner phụ trách | Trạng thái xác nhận |
|---|---|---|
| Điều phối pilot & sản phẩm | Chủ dự án AgriCycle (cùng GVHD khi trình diễn học thuật) | Đã phân công |
| Hộ nông dân / HTX nguồn cung | Đầu mối nhóm hộ / HTX Cam Lâm | **Phụ thuộc — cần thỏa thuận tham gia bằng văn bản** |
| Đơn vị thu mua (trại nấm / ủ phân hữu cơ) | Đầu mối người mua khu vực Cam Lâm | **Phụ thuộc — cần xác nhận nhu cầu & tiêu chuẩn ẩm** |
| Vận tải chặng ngắn | Đội xe ba gác / xe tải nhỏ địa phương | **Phụ thuộc — cần bảng giá tuyến thực tế** |
| Điểm tập kết tạm | Kho/sân phơi hộ đầu mối | **Phụ thuộc — chưa tạo bản ghi giả trên Production** |

## 3. Tiêu chuẩn chất lượng & quy trình giao nhận
1. Người bán tạo bản nháp bằng giọng nói tiếng Việt hoặc form B2B, tự kiểm tra và khai rõ: khối lượng, đơn vị gốc, độ ẩm tự khai (*chưa kiểm định*), tạp chất, hình thức đóng gói.
2. Người mua tạo đơn COD (có `idempotency_key`) hoặc gửi RFQ thương lượng nhiều vòng.
3. Khi giao hàng, hai bên ghi nhận **phiếu cân / `delivery_receipts`** (khối lượng thực nhận, ảnh/biên bản nếu có) và đối soát `cod_settlements`.
4. Nếu có lệch khối lượng/chất lượng, mở khiếu nại `order_disputes` (SLA xử lý **72 giờ**).
5. Lô có đủ bằng chứng giao nhận & cự ly vận đơn mới được đưa vào chỉ tiêu **CO₂e ròng tham khảo**.

## 4. Thu thập dữ liệu, KPI mục tiêu & điều kiện vào / ra
- **Tách dữ liệu:** Mọi đơn pilot phải gắn `scope = 'pilot'`, tách khỏi dữ liệu `demo` và `production`.
- **KPI theo dõi (định nghĩa tại `docs/KPI_DICTIONARY.md`):**
  - Số người bán/người mua hoạt động (`activeBuyerCount`, `activeSellerCount`).
  - `fillRate` (đơn hoàn thành / tổng đơn phát sinh).
  - `onTimeDeliveryRate` (chỉ tính khi đủ cả `promisedAt` và `deliveredAt`; thiếu dữ liệu báo `unknown`).
  - `repeatBuyerRate` và `esgCoverageRate`.
- **Điều kiện vào (Entry Criteria):** Ít nhất 2 hộ cung, 1 đầu mối mua xác nhận quy trình COD, hoàn tất hướng dẫn sử dụng & kênh ticket hỗ trợ.
- **Điều kiện ra (Exit Criteria):** Đánh giá lại sau 4–6 tuần vận hành mẫu: `0` lỗi mất tiền/trùng đơn, `0` sự cố rò rỉ dữ liệu chéo tổ chức, tỷ lệ tranh chấp quá hạn SLA 72h = `0%`. Quyết định mở rộng hoặc thu phí do chủ dự án phê duyệt riêng.
