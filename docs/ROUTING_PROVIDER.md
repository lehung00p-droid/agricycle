# Adapter Định tuyến Đường bộ (Phase 4)

## 1. Cấu hình biến môi trường (chỉ tên biến)
- `ROUTING_PROVIDER`: `disabled` (mặc định) | `osrm` | `ors`
- `ROUTING_PROVIDER_URL`: URL dịch vụ định tuyến tương ứng
- `ROUTING_API_KEY`: khóa API (bắt buộc nếu dùng `ors`)
- `ROUTING_TIMEOUT_MS`: timeout mỗi yêu cầu (mặc định `4000` ms)

## 2. Hành vi an toàn & Fallback
- Kiểm tra giới hạn địa lý Việt Nam (`[8.0..23.5, 102.0..117.0]`). Bảo toàn bản đồ `VIETNAM_MAX_BOUNDS` và nhãn **Quần đảo Hoàng Sa (Việt Nam)** & **Quần đảo Trường Sa (Việt Nam)**.
- Cache trong bộ nhớ TTL `10` phút theo cặp tọa độ & provider.
- Khi chưa cấu hình provider, timeout, `NoRoute` hoặc lỗi HTTP → fallback minh bạch sang khoảng cách đường chim bay (`distanceMethod: 'haversine_straight_line'`, `isFallback: true`, `canConfirmBindingFreight: false`) kèm lý do & dấu thời gian.
- Tọa độ `area_rounded` / `estimated` / `unknown` luôn bật cảnh báo và đặt `canConfirmBindingFreight: false`.
