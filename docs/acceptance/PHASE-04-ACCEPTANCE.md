# Báo cáo Nghiệm thu — Phase 4 (Logistics, kho và điểm tập kết)

> Ngày nghiệm thu: **2027-01-01**  
> Nguồn đối chiếu: `04-Logistics-kho-va-diem-tap-ket.md` & `04-Nghiem-thu-Phase-4.md`  
> Nhánh kiểm định: **`feature/p4-logistics-hubs-dispatch`** (tách từ `main` @ `6ea6d36`)

## 1. Bảng truy vết yêu cầu (`4.1` → `4.7` vs `QA-04-01` → `QA-04-07`)

| ID | Tiêu chí | Ca kiểm thử | Expected | Actual | Bằng chứng | Verdict |
|---|---|---|---|---|---|---|
| `4.1` | Đối tác vận tải, vai trò `transporter/dispatcher/driver`, xe tải 2.000 kg / 10 m³, admin xác minh | `QA-04-01` | Chặn người ngoài, lưu tải/thể tích, chỉ admin xác minh | Đạt | `20270104000100_phase4_logistics_hubs_dispatch.sql`; `tests/sql/phase4-logistics-dispatch.test.ts` | **PASS** |
| `4.2` | Hub 5.000 kg, nhập 3.000, xuất 1.000, chặn nhập 4.000, sổ bất biến, lịch hẹn | `QA-04-02` | Tồn 2.000, chặn `HUB_CAPACITY_EXCEEDED`, chặn giờ sai | Đạt | `record_hub_stock_movement`, `hub_inventory_ledger`, `book_hub_appointment` | **PASS** |
| `4.3` | Adapter định tuyến (`osrm`/`ors`/`disabled`), timeout, cache, no-route fallback, tọa độ làm tròn | `QA-04-03` | Fallback nhãn rõ, cache hit, `canConfirmBindingFreight=false` khi làm tròn | Đạt | `src/modules/logistics/routing.ts`; `POST /api/logistics/route`; `tests/unit/phase4-logistics-routing.test.ts` | **PASS** |
| `4.4` | 1.300 kg rơm @ 130 kg/m³ = 10 m³ vs xe 2.000 kg / 8 m³; TCO không trùng phí bốc xếp | `QA-04-04` | `tripsByVolume=2`, `singleVehicleFits=false`, deduplicate loading fee | Đạt | `evaluateCustomVehicleCapacity`, `computeTransparentTco` | **PASS** |
| `4.5` | Gom 600+700 → 1.000 kg, loại nguồn ẩm cao, báo thiếu khi đòi 2.000 kg, kiểm tra chỉnh tay | `QA-04-05` | Loại đúng lý do, báo thiếu 700 kg, chặn trùng/MOQ/vượt tồn | Đạt | `src/modules/sourcing/matcher.ts`; `tests/unit/phase4-logistics-routing.test.ts` | **PASS** |
| `4.6` | Báo giá → điều phối → pickup → in_transit → giao 1 phần có phiếu cân, cách ly RLS | `QA-04-06` | Chặn quá tải/quá thể tích/sai giờ; người ngoài không đọc được chuyến | Đạt | `dispatch_trip`, `update_trip_status`, `can_access_trip` | **PASS** |
| `4.7` | Retry POD chống trùng, lưu cự ly thực tế tách khỏi ước tính để Phase 6 dùng | `QA-04-07` | Retry trả cùng `id`, `trip_pod_proofs=1`, cập nhật `actual_distance_km` | Đạt | `record_trip_pod`; `tests/sql/phase4-logistics-dispatch.test.ts` | **PASS** |

**Tỷ lệ PASS:** **`7/7` (`100%`)**, `0` FAIL, `0` BLOCKED.

## 2. Hướng dẫn chủ dự án bấm thử
1. Mở `/logistics` → kiểm tra bảng điểm tập kết có thêm cột **Tồn / Sức chứa (kg)** và **Loại điểm**, bản đồ vẫn hiển thị **Quần đảo Hoàng Sa (Việt Nam)** & **Quần đảo Trường Sa (Việt Nam)**. **[ ] Đạt / [ ] Chưa đạt**
2. Nhập điểm đi/điểm đến và bấm **Tính & so sánh phương án** → xác nhận hiển thị nguồn định tuyến `haversine_fallback` rõ ràng khi chưa cấu hình provider đường bộ. **[ ] Đạt / [ ] Chưa đạt**
3. Đăng nhập và mở khối **Điều phối vận tải & Kho tập kết** → thử 3 tab **Đối tác & Xe**, **Nhập/Xuất kho & Lịch hẹn**, **Ghi nhận POD**. **[ ] Đạt / [ ] Chưa đạt**

## 3. Kết luận cuối
- **Kết luận: `GO` cho Phase 4.**
