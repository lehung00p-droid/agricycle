# Mô hình trạng thái đơn hàng, giao nhận & khiếu nại — AgriCycle (Phase 2)

> Cập nhật: **2027-01-01** · Schema: Migration #23 (`20270102000100_phase2_transactions_disputes.sql`).

## 1. Vòng đời `order_items` (kiểm soát tại DB trigger `order_items_before_update` & `guard_fulfillment`)

```mermaid
stateDiagram-v2
  [*] --> pending: place_order (trừ kho nguyên tử, snapshot giá/weight/CO₂e)
  pending --> confirmed: farmer/admin (chặn nếu reconciliation_hold hoặc online chưa paid)
  pending --> cancelled: buyer/farmer/admin (tự hoàn kho)
  confirmed --> shipping: farmer/admin
  confirmed --> cancelled: farmer/admin (tự hoàn kho)
  shipping --> completed: buyer/admin hoặc confirm_delivery_receipt (accept / partial_accept)
  shipping --> cancelled: farmer/admin hoặc confirm_delivery_receipt (reject)
  completed --> cancelled: admin (không tự hoàn kho, chờ xác nhận nhập kho)
```

- **Lịch sử:** mọi chuyển đổi ghi vào `public.order_status_history` (gồm `from_status`, `to_status`, `changed_by`, `reason`, `metadata`, `created_at`).
- **Ngăn chuyển sai thứ tự:** `is_valid_transition()` chặn `pending -> completed`, `cancelled -> *`, v.v. (`INVALID_TRANSITION`).
- **Trạng thái tổng `orders.status`:** tự động suy ra trong `order_items_after_status()` từ các dòng `order_items` (hỗ trợ đơn nhiều người bán).

## 2. Phiếu cân giao nhận (`delivery_receipts`)

| Trạng thái | Tác nhân | Ghi chú |
|---|---|---|
| `submitted` | Người bán (`submit_delivery_receipt`) | Nhập số lượng thực giao (`0 <= delivered <= ordered`) và khối lượng cân (kg) |
| `revision_requested` | Người mua (`confirm_delivery_receipt`) | Yêu cầu sửa phiếu cân; đơn giữ `shipping` |
| `accepted` | Người mua | `accepted_qty = delivered_qty = ordered_qty`; chuyển item sang `completed` |
| `partial_accepted` | Người mua | `0 < accepted_qty < ordered_qty`; tính lại `payable_amount` & tỷ lệ `co2e_kg` |
| `rejected` | Người mua | `accepted_qty = 0`; item chuyển `cancelled`, `cod_settlements` về `adjusted` |

- **Nhập kho chống trùng:** `confirm_receipt_stock_return` khóa dòng và đồng bộ `stock_returns.received_at`, đảm bảo cả farmer lẫn admin không thể hoàn kho hai lần (`RETURN_ALREADY_CONFIRMED` / `NO_PENDING_RETURN`).

## 3. Khiếu nại đơn hàng (`order_disputes`)

- Trạng thái: `open` → `under_review` / `awaiting_info` → `resolved_buyer` | `resolved_seller` | `resolved_split` | `rejected`.
- SLA mặc định **72 giờ** (`sla_due_at`), chỉ **1 khiếu nại mở** trên mỗi `order_item_id`.
- RLS chỉ cho phép `buyer_id`, `farmer_id`, `admin` đọc/nhắn tin; quyết định admin ghi `admin_audit_logs`.
