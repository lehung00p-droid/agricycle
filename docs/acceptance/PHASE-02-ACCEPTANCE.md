# Báo cáo Nghiệm thu — Phase 2 (Giao dịch, đơn hàng & đối soát)

> Ngày nghiệm thu: **2027-01-01**  
> Nguồn đối chiếu: `02-Giao-dich-va-don-hang.md` (Phase 2) & `02-Nghiem-thu-Phase-2.md` (Nghiệm thu 2)  
> Nhánh kiểm định: **`feature/p2-transactions-disputes`** (tách từ `main` @ `d1d15da`)

---

## 1. Phạm vi, môi trường & mức xác minh

| Hạng mục | Local | Staging (`dfuvvoyslrpzmekncumo`) | Production (`anawrcyvbzqpmqydnylw`) |
|---|---|---|---|
| Schema / Migrations | `23` migrations (PGlite) | `23` migrations (`20270102000100` đã áp) | `23` migrations (`20270102000100` đã áp) |
| RLS / Security Advisors | PGlite | `54/54` bật RLS, `ERROR_COUNT=0` | `54/54` bật RLS, `ERROR_COUNT=0` |
| Dữ liệu trước / sau | Fixture PGlite | `cod_settlements=2` backfilled | `listings=12`, `demands=2`, `users=14`, `orders=10`, `carbon_ledger=8`, `cod_settlements=12` |
| Feature flag | `PAYMENT_PROVIDER=none` | `PAYMENT_PROVIDER=none` | `PAYMENT_PROVIDER=none` (COD-only) |

---

## 2. Bảng truy vết yêu cầu (`2.1` → `2.7` vs `QA-02-01` → `QA-02-07`)

| ID yêu cầu gốc | Tiêu chí | ID ca kiểm thử | Môi trường/role | Expected | Actual | Bằng chứng | Verdict | ID bug |
|---|---|---|---|---|---|---|---|---|
| `2.1` | State machine, lý do/metadata lịch sử, chặn nhảy trạng thái & seller khác | `QA-02-01` | Local PGlite / `sellerA`, `sellerB` | Chặn `pending -> completed` & cross-seller; ghi `order_status_history` | `FORBIDDEN_TRANSITION` & `NOT_FOUND` (chống dò ID), lịch sử `['pending','confirmed']` | `docs/ORDER_STATE_MACHINE.md`; `tests/sql/phase2-transactions-disputes.test.ts` | **PASS** | — |
| `2.2` | MOQ, snapshot giá/weight/CO₂e tại đặt đơn, oversell guard | `QA-02-02` | Local PGlite / `buyerA`, `buyerB` | `100 kg @ 4.000đ`, MOQ `10`: chặn `9`/`101`, chỉ 1 buyer mua `70 kg`, snapshot giữ `4.000đ` | Đúng 100%, `payable_amount = 280.000đ` | `place_order()`; `tests/sql/phase2-transactions-disputes.test.ts` | **PASS** | — |
| `2.3` | Checkout `25 kg × 4.000 + 15.000 = 115.000đ`, tách nhiều seller, idempotency retry, nút cập nhật giá mới | `QA-02-03` | Local PGlite + UI `/checkout` | Tổng `115.000đ`, tách `2` `cod_settlements`, retry trả cùng `order_id`, lệch payload báo `IDEMPOTENCY_CONFLICT` | Đạt 100%; UI hiển thị nhóm nhà cung cấp & nút `"Cập nhật giá & tồn kho mới nhất"` | `src/app/checkout/checkout-form.tsx`; `tests/sql/phase2-transactions-disputes.test.ts` | **PASS** | — |
| `2.4` | Phiếu cân (`100 -> 80 giao -> 70 nhận / 10 từ chối`), yêu cầu sửa, CO₂e tỷ lệ & hoàn kho đơn nhất | `QA-02-04` | Local PGlite + UI farmer/buyer | `payable = 280.000đ`, `co2e_kg = 0.7x`, hoàn kho `30 kg` 1 lần, chặn gọi trùng | `RETURN_ALREADY_CONFIRMED` & đồng bộ `stock_returns` | `delivery_receipts`; `submit_delivery_receipt`, `confirm_delivery_receipt`, `confirm_receipt_stock_return` | **PASS** | — |
| `2.5` | Đối soát COD (`expected/collected/refunded/discrepancy`), admin điều chỉnh + audit. Online sandbox giữ `PAYMENT_PROVIDER=none` | `QA-02-05` | Local PGlite + UI `/admin/reconciliation?tab=cod` | Thu `90k/100k` → `discrepancy -10k`, chặn non-admin, admin ghi audit log. PayOS live sandbox: hoãn theo cấu hình | COD đạt 100%. Offline webhook contract (`tests/unit/payos.test.ts`) PASS; live PayOS sandbox `NOT TESTED` (chờ kích hoạt) | `docs/PAYMENT_RECONCILIATION.md`; `cod_settlements`; `tests/sql/phase2-transactions-disputes.test.ts` | **PASS** *(COD-only; online sandbox chưa bật theo chính sách)* | — |
| `2.6` | Khiếu nại đơn hàng (SLA 72h, RLS cách ly, thread tin nhắn, admin xử lý + audit) & chặn review sai | `QA-02-06` | Local PGlite + UI buyer/admin | Seller khác đọc `0` dòng & `FORBIDDEN`; review trước `completed` hoặc trùng bị chặn | Đạt 100% (`NOT_COMPLETED`, `ALREADY_REVIEWED`, `admin_audit_logs`) | `order_disputes`; `order_dispute_messages`; `src/app/admin/reconciliation/cod-disputes.tsx` | **PASS** | `BUG-011` *(đã giải quyết phần POD/phiếu cân/tranh chấp)* |
| `2.7` | Race/idempotency/carbon không đếm đôi/không âm kho | `QA-02-07` | Local PGlite (`19/19` file, `110/110` test) | Đúng `2` dòng `carbon_ledger`, tồn kho không âm, không trùng hoàn kho | Toàn bộ `19/19` file SQL test PASS | `docs/TRANSACTION_TEST_REPORT.md` | **PASS** | — |

**Tỷ lệ PASS:** **`7/7` nhóm yêu cầu bắt buộc (COD-only)** = **`100%` PASS** (`0` FAIL, `0` BLOCKED). *(Thanh toán online PayOS sandbox ghi rõ `NOT TESTED` do chưa bật `PAYMENT_PROVIDER=none`.)*

---

## 3. Hướng dẫn chủ dự án bấm thử

1. **Checkout nhiều nhà cung cấp:** Thêm 2 tin từ 2 người bán vào giỏ → mở `/checkout` → thấy hộp **Đơn tách theo 2 nhà cung cấp** và nút cập nhật giá khi có lỗi. **[ ] Đạt / [ ] Chưa đạt**
2. **Phiếu cân & thu COD (trên Staging):** Đăng nhập tài khoản nông dân → `/farmer/orders` → mở **Phiếu cân & giao nhận** trên đơn `confirmed`/`shipping` → nhập số thực giao + kg → lưu. **[ ] Đạt / [ ] Chưa đạt**
3. **Xác nhận giao nhận & khiếu nại (trên Staging):** Đăng nhập người mua → `/profile/orders/[id]` → mở **Xác nhận phiếu cân giao nhận** (hoặc **Mở khiếu nại**). **[ ] Đạt / [ ] Chưa đạt**
4. **Admin đối soát COD & khiếu nại:** Đăng nhập admin → `/admin/reconciliation?tab=cod` và `/admin/reconciliation?tab=disputes`. **[ ] Đạt / [ ] Chưa đạt**

---

## 4. Kết luận cuối

- **Local:** `lint` `0`, `typecheck` `0`, `test:sql` **`19/19` (`110/110`)**, `npm test` **`37/37` (`207/207`)**, clean `build` **`55/55`**, `local-http` **`8/8`**, `npm audit` **`0 vulnerabilities`**.
- **Staging (`dfuvvoyslrpzmekncumo`) & Production (`anawrcyvbzqpmqydnylw`):** Migration #23 (`20270102000100`) đã áp, **`54/54` bảng bật RLS**, `ERROR_COUNT=0` security advisors, không mất dữ liệu.
- **Kết luận: `GO` cho Phase 2 (COD-only).**
