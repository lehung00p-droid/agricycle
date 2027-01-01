# Phương pháp Dữ liệu Thị trường & Dự báo Mùa vụ (Phase 5)

## 1. Thống kê giá (`src/modules/prices/stats.ts`)
- Tách bạch tuyệt đối 3 phạm vi: `ask` (giá chào bán), `tx` (giá khớp hoàn thành), `contract` (giá hợp đồng).
- Chuẩn hóa về `VND/kg`, lọc đúng kỳ thời gian (`periodStart` / `periodEnd`).
- Quy tắc đủ mẫu: tối thiểu `2` mẫu (`minSamples = 2`). Nhóm ít hơn trả `sufficient: false`, `median: null` (không bịa số).
- Chính sách outlier tùy chọn: `1.5 × IQR` khi số mẫu `≥ 4`, báo rõ `excludedOutliersCount`.

## 2. Dự báo mùa vụ & cảnh báo (`src/modules/seasons/forecast.ts`)
- Baseline `moving-avg-3m-v1` với chia train/test theo trình tự thời gian (không rò rỉ tương lai / zero leakage).
- Tối thiểu `6` tháng lịch sử để chạy backtest (tính `MAE`, `coveragePct`, khoảng `[low, mid, high]`). Nếu thiếu lịch sử → trả `status: 'insufficient_history'`, `forecast: null`.
- Phân tách rõ 3 lớp sản lượng: `declared` (tự khai), `projected` (dự kiến), `confirmed` (đã xác nhận).
- Quyền tắt cảnh báo: `public.market_alert_preferences` (opt-out theo từng loại hoặc toàn bộ).
