# Phương pháp Tính Carbon & ESG (Phase 6)

- **Phiên bản baseline:** `AGC-CO2E-2026.1` (ước tính nội bộ tham khảo — **không** phải tín chỉ carbon đã kiểm định và **không** phải chứng nhận ISO).
- **Công thức tái lập (`reproduceItemCarbonCalculation`):**
  - `CO₂e gộp = Khối lượng đủ điều kiện (kg) × Hệ số danh mục snapshot tại giao dịch`
  - `CO₂e ròng = CO₂e gộp − Phát thải vận chuyển − Phát thải xử lý + Điều chỉnh kiểm toán`
  - **Quy tắc thiếu dữ liệu:** Nếu chưa đủ bằng chứng cự ly vận chuyển (`transport_covered_items < completed_items`), `net_co2e_kg = null` và `net_status = 'insufficient_transport_data'` (tuyệt đối không coi thiếu là `0`).
- **Chống tính trùng:** Phạm vi toàn nền tảng chỉ cộng 1 chiều (người bán). Khi hủy/trả hàng, reversal dùng đúng hệ số snapshot ban đầu.
- **Hiện trạng dữ liệu thật Production:** `382,5 kg` CO₂e gộp ước tính (`1.950 kg`, `0/4` vận đơn → `net_status = insufficient_transport_data`).
