# Chuẩn hồ sơ chất lượng phụ phẩm — AgriCycle (Phase 3)

> Cập nhật: **2027-01-01** · Schema: `public.listings` (Migration #24).

| Trường | Ràng buộc | Quy ước |
|---|---|---|
| `moisture_pct` | `0..100` (nullable) | `null` = chưa khai báo (khác `0%`) |
| `impurity_pct` | `0..100` (nullable) | `null` = chưa khai báo |
| `unit_weight_kg_override` | `> 0` (nullable) | Trọng lượng thực tế/kiện theo lô |
| `harvest_date`, `available_until` | `available_until >= harvest_date` | Kiểm tra tại server Zod & DB |
| `storage_method` | `dry_covered`, `open_air`, `silo`, `baled_wrapped`, `cold_storage`, `other` | Cách bảo quản |
| `quality_grade` | `A`, `B`, `C`, `ungraded` | Phân hạng |
| `quality_verification_status` | `self_declared`, `org_checked`, `lab_verified` | Nguồn gốc xác minh |

- Cả 7 cột mới được `GRANT SELECT` riêng cho `anon, authenticated` (giữ kín `lat`/`lng`).
- Hàm so sánh `src/lib/browse-compare.ts` tính giá chuẩn hóa `VND/kg` (ví dụ `35.000đ/bó 8 kg = 4.375đ/kg`) và xếp các tin thiếu hệ số xuống cuối.
