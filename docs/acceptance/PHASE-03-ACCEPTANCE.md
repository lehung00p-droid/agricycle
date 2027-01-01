# Báo cáo Nghiệm thu — Phase 3 (Marketplace B2B & Dashboard doanh nghiệp)

> Ngày nghiệm thu: **2027-01-01**  
> Nguồn đối chiếu: `03-Marketplace-B2B-va-dashboard.md` (Phase 3) & `03-Nghiem-thu-Phase-3.md` (Nghiệm thu 3)  
> Nhánh kiểm định: **`feature/p3-b2b-marketplace`** (tách từ `main` @ `df4c7a7`)

---

## 1. Bảng truy vết yêu cầu (`3.1` → `3.7` vs `QA-03-01` → `QA-03-07`)

| ID | Tiêu chí | Ca kiểm thử | Expected | Actual | Bằng chứng | Verdict |
|---|---|---|---|---|---|---|
| `3.1` | Hồ sơ chất lượng (độ ẩm, tạp chất, trọng lượng kiện, ngày thu hoạch, hạn bán, bảo quản, grade), chặn `110%`/ngày sai, cấp `SELECT` cột công khai | `QA-03-01` | Lưu đúng, chặn dữ liệu sai, `anon` đọc được cột mới, vẫn chặn `lat`/`lng` | Đạt 100% | `20270103000100_phase3_b2b_marketplace.sql`; `tests/sql/phase3-b2b-marketplace.test.ts`; `docs/QUALITY_SPECIFICATIONS.md` | **PASS** |
| `3.2` | Giá chuẩn hóa `35.000/bó × 8 kg = 4.375đ/kg` vs `5.000đ/kg`, lọc `null` ≠ `0`, `saved_searches` riêng chủ | `QA-03-02` | Sort đúng, không đánh đồng `null` với `0`, cách ly `saved_searches` | Đạt 100% | `src/lib/browse-compare.ts`; `tests/unit/phase3-b2b-csv-export.test.ts`; `tests/sql/phase3-b2b-marketplace.test.ts` | **PASS** |
| `3.3` | RFQ tách 2 nguồn (`600 + 400 = 1.000 kg`), chuyển thành đơn chuẩn Phase 2, chặn quote hết hạn | `QA-03-03` | Tạo `2` `cod_settlements` đúng tiền, quote hết hạn báo `RFQ_EXPIRED` | Đạt 100% | `accept_rfq_and_create_order()`; `tests/sql/phase3-b2b-marketplace.test.ts` | **PASS** |
| `3.4` | Kế hoạch tháng/quý, duyệt vượt ngân sách cần `owner`/`admin`, khóa sau duyệt, hợp đồng/lịch giao không tự tạo đơn | `QA-03-04` | Chặn `procurement_manager` duyệt `80tr > 50tr`, `PLAN_LOCKED`, không tự sinh đơn | Đạt 100% | `docs/B2B_WORKFLOWS.md`; `src/app/organizations/[slug]/b2b-panel.tsx` | **PASS** |
| `3.5` | Tổ chức RBAC & CSV preview phát hiện trùng lặp, giá âm, sai đơn vị | `QA-03-05` | Chặn trùng/lỗi, commit theo chính sách | Đạt 100% | `src/modules/organizations/csv.ts`; `tests/unit/phase3-b2b-csv-export.test.ts` | **PASS** |
| `3.6` | Xuất báo cáo CSV theo tenant, chống formula injection (`=1+1` → `'=1+1`) | `QA-03-06` | Route `/api/b2b/export` kiểm tra quyền thành viên/admin, escape công thức | Đạt 100% | `src/app/api/b2b/export/route.ts`; `tests/unit/phase3-b2b-csv-export.test.ts` | **PASS** |
| `3.7` | Hồ sơ xác minh riêng tư (`org_verification_submissions`), badge công khai có hạn, điểm uy tín thật (`0` đơn → chưa đủ dữ liệu) | `QA-03-07` | Chặn `anon`/org khác đọc `document_refs`, admin duyệt + audit log | Đạt 100% | `docs/ORG_RBAC.md`; `tests/sql/phase3-b2b-marketplace.test.ts` | **PASS** |

**Tỷ lệ PASS:** **`7/7` (`100%`)**, `0` FAIL, `0` BLOCKED.

## 2. Hướng dẫn chủ dự án bấm thử
1. Mở `/organizations/[slug]` (thành viên tổ chức) → thấy mục **Kế hoạch thu mua & Hợp đồng B2B**, nút **Xuất CSV báo cáo tổ chức**, và mục **Nộp hồ sơ xác minh pháp nhân (riêng tư)**. **[ ] Đạt / [ ] Chưa đạt**
2. Kiểm tra `/api/b2b/export?org=00000000-0000-0000-0000-000000000000` khi chưa đăng nhập → trả `401`. **[ ] Đạt / [ ] Chưa đạt**

## 3. Kết luận cuối
- **Kết luận: `GO` cho Phase 3.**
