# Từ điển dữ liệu & Chuẩn nghiệp vụ — AgriCycle (Phase 1)

> Cập nhật: **2027-01-01** · Nhánh: `feature/p1-data-security-legal` · Migration mới nhất: `20270101000100_phase1_data_security_legal.sql`.

---

## 1. Quy ước chung
- **Tiền tệ:** VND (`numeric(12,0)` / số nguyên, không dùng dấu phẩy động).
- **Múi giờ nghiệp vụ:** `Asia/Ho_Chi_Minh` (`UTC+7`) cho kiểm tra hạn nhu cầu `needed_by`, thống kê và bảng xếp hạng.
- **Độ chính xác tọa độ:** `pickup_locations` (riêng tư, chính xác); `listings.area_lat/area_lng` (công khai, làm tròn `0.1°` khi người bán bật `share_area = true`).

## 2. Quy tắc Nhu cầu thu mua (`public.buyer_demands`) — Fixes `BUG-002`
| Cột | Kiểu / Ràng buộc | Ý nghĩa |
|---|---|---|
| `visibility` | `text` ∈ `('public','org_only','private')` | Mặc định `'public'`. `org_only` bắt buộc có `buyer_org_id` |
| `needed_by` | `date nullable` | Nếu có, phải `>= (now() at time zone 'Asia/Ho_Chi_Minh')::date` mới thuộc phạm vi công khai còn hạn |
| `status` | `text` ∈ `('open','fulfilled','closed')` | Chỉ `'open'` xuất hiện trên bảng công khai |

**Quy tắc đồng bộ `/demands` ↔ `/ai`:** Cả policy `demands_select_public` và RPC `get_market_price_reference()` đều áp dụng cùng mệnh đề:
`status = 'open' AND visibility = 'public' AND (needed_by IS NULL OR needed_by >= vietnam_today)` (`open_demands_scope = 'public_active'`).

## 3. Địa giới hành chính 34 tỉnh/thành (`NQ-202-2025-QH15`) — Fixes `BUG-003`
| Bảng / Cột | Ràng buộc | Ý nghĩa |
|---|---|---|
| `public.admin_regions` | `code` PK (34 đơn vị: 6 TP, 28 tỉnh) | Mã chuẩn, tên chính thức, loại, tọa độ trung tâm, `catalog_version` |
| `public.admin_region_aliases` | `alias_norm` PK → `target_code` | Tên không dấu, tên tỉnh cũ trước sáp nhập (`is_former_province`), `effective_from = 2025-07-01` |
| `listings.region_original` | `text` | Lưu nguyên bản chuỗi địa chỉ ban đầu, không bị ghi đè mất dấu vết |
| `listings.province_code` | FK `admin_regions(code)` nullable | `NULL` khi vùng mơ hồ (`tây nguyên`, `miền tây`, …) hoặc chưa ánh xạ |
| `listings.region_resolution_status` | `'canonical' \| 'mapped_from_former' \| 'ambiguous' \| 'unmapped' \| 'manual_confirmed'` | Trạng thái ánh xạ; `manual_confirmed` không bị backfill ghi đè |

**Ánh xạ quan trọng đã kiểm chứng:** `Long An → TN (Tây Ninh)`, `Tiền Giang → DT (Đồng Tháp)`, `Bến Tre → VL (Vĩnh Long)`, `Hậu Giang → CT (TP. Cần Thơ)`. Các chuỗi mơ hồ như `tây nguyên` giữ `province_code = NULL`, `ambiguous`.

## 4. Đơn vị tính, quy đổi & tồn kho — Fixes `BUG-004`
- **Đơn vị chuẩn (`UNITS`):** `kg`, `tấn`, `bó`, `trái`, `bao`, `thùng`, `cuộn`, `m³`.
- **Cột quy đổi trên `public.listings`:**
  - `unit_weight_kg_override` (`numeric(12,4)`, `> 0` hoặc `NULL`): trọng lượng khai báo theo lô (VD: cuộn rơm 18 kg).
  - `conversion_source`: `'exact_kg' | 'lot_declared' | 'category_default' | 'unconvertible'`.
  - `weight_precision`: `'exact' | 'estimated' | 'unknown'`.
- **Quy tắc tính toán (`src/lib/inventory.ts`):**
  - `kg = 1`, `tấn = 1000` (`exact`).
  - Đơn vị không có hệ số (`m³`, `cuộn` không override) trả `null` (**không** đoán khối lượng giả).
  - `available = max(0, physical_stock - committed_pending_confirmed)` tính riêng theo **từng đơn vị gốc**, không cộng lẫn `kg` với `bó`/`bao`.

## 5. Chính sách & yêu cầu dữ liệu cá nhân
- `public.users.consent_version`: mã phiên bản chính sách đã chấp thuận (hiện tại `2026.1-draft`).
- `public.policy_consents`: nhật ký chấp thuận **chỉ thêm (immutable)** theo `(user_id, policy_type, policy_version, source, accepted_at)`.
- `public.privacy_requests`: yêu cầu quyền dữ liệu (`access`, `export`, `rectify`, `restrict`, `object`, `delete`, `withdraw_consent`), SLA tham khảo `due_ack_at = +2 ngày`, `due_complete_at = +15 ngày`.
