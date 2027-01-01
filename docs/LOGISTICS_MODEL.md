# Mô hình Logistics, Điểm tập kết & TCO (Phase 4)

## 1. Đối tác vận tải & phương tiện
- Bảng: `public.carriers`, `public.carrier_members` (`transporter | dispatcher | driver`), `public.carrier_vehicles`.
- Quyền: chỉ thành viên vận tải/điều phối/tài xế được gán hoặc admin mới đọc chuyến (`can_access_trip`). Trạng thái xác minh `verification_status` chỉ do `admin_verify_carrier` thay đổi (ghi `admin_audit_logs`).

## 2. Điểm tập kết & kho
- Bổ sung trên `public.collection_hubs`: `hub_code`, `coord_precision` (`exact_verified | area_rounded | estimated | unknown`), `capacity_kg`, `capacity_m3`, `current_stock_kg`, `operating_hours`, `manager_id`, `hub_status` (`demo | planned | active | inactive`).
- Sổ cái tồn kho bất biến `public.hub_inventory_ledger` + kiểm tra sức chứa `HUB_CAPACITY_EXCEEDED` và thiếu tồn `HUB_STOCK_INSUFFICIENT`.
- Lịch hẹn giao/nhận `public.hub_appointments` ràng buộc `scheduled_end > scheduled_start`.

## 3. TCO minh bạch & giới hạn thể tích/tải trọng
- `evaluateCustomVehicleCapacity()` xét đồng thời tải trọng (kg) và thể tích cồng kềnh (m³): ví dụ `1.300 kg` rơm mật độ `130 kg/m³` = `10 m³` vượt thùng `8 m³` → cần `2` chuyến (`limitingFactor = 'volume'`).
- `computeTransparentTco()` chống cộng trùng phí bốc xếp khi báo giá vận tải đã bao gồm bốc xếp (`quoteIncludesLoading = true`).
