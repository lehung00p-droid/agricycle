# Quy trình Điều phối Chuyến & POD (Phase 4)

1. Tạo báo giá vận tải `freight_quotes` có bóc tách phí và `valid_until`.
2. Điều phối `dispatch_trip`: kiểm tra xe thuộc đơn vị vận tải, tài xế là thành viên hoạt động, chặn quá tải (`VEHICLE_OVERWEIGHT`), quá thể tích (`VEHICLE_OVERVOLUME`), khung giờ giao không hợp lệ (`INVALID_DELIVERY_WINDOW`), báo giá hết hạn (`QUOTE_EXPIRED`).
3. Cập nhật trạng thái chuyến (`assigned → pickup → in_transit → partial_delivered | delivered | failed | rescheduled`) ghi vào `trip_events` bất biến.
4. Ghi nhận bằng chứng giao nhận `record_trip_pod` có khóa chống trùng `(trip_id, idempotency_key)`: thử lại khi mất mạng trả về đúng chứng từ cũ, không tạo trùng. Khi có `actual_distance_km` và gắn `shipment_id`, hệ thống đồng bộ để báo cáo Carbon ESG Phase 6 sử dụng số liệu thực tế tách biệt khỏi ước tính.
