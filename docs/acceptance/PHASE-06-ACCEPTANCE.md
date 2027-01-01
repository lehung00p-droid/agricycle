# Báo cáo Nghiệm thu — Phase 6 (Carbon, ESG và truy xuất nguồn gốc)

> Ngày nghiệm thu: **2027-01-01**  
> Nguồn đối chiếu: `06-Carbon-ESG-va-truy-xuat.md` & `06-Nghiem-thu-Phase-6.md`  
> Nhánh kiểm định: **`feature/p6-carbon-esg-traceability`** (tách từ `main` @ `6a7391c`)

## 1. Bảng truy vết yêu cầu (`6.1` → `6.7` vs `QA-06-01` → `QA-06-07`)

| ID | Tiêu chí | Ca kiểm thử | Expected | Actual | Bằng chứng | Verdict |
|---|---|---|---|---|---|---|
| `6.1` | Tạo lô `1.000 kg`, split `600/400`, chặn `1.100`, merge lại `1.000`, QR không lộ PII | `QA-06-01` | Bảo toàn khối lượng, `MASS_CONSERVATION_VIOLATION`, zero PII | Đạt | `20270106000100_phase6_carbon_passport_evidence.sql`; `tests/sql/phase6-carbon-passport.test.ts` | **PASS** |
| `6.2` | Bằng chứng `self_declared`, admin duyệt, amend tăng version + lưu audit bất biến | `QA-06-02` | Chặn non-admin duyệt, RLS cách ly, audit immutable | Đạt | `carbon_evidence_records`, `carbon_evidence_audit` | **PASS** |
| `6.3` | `1.000 × 0,2 = 200` gộp, `-30 -10 = 160` ròng; thiếu cự ly → `null` | `QA-06-03` | Đúng công thức, không coi thiếu là `0` | Đạt | `reproduceItemCarbonCalculation` | **PASS** |
| `6.4` | Không đếm đôi, reversal theo snapshot factor | `QA-06-04` | Đạt theo `carbon-esg.test.ts` + snapshot ledger | Đạt | `tests/sql/carbon-esg.test.ts`, `docs/CARBON_METHODOLOGY.md` | **PASS** |
| `6.5` | Xuất CSV/JSON/XLS/Audit bundle chống formula injection | `QA-06-05` | Neutralize `=SUM(1,2)`, đủ metadata | Đạt | `buildEsgCsvReport`, `buildEsgAuditBundle` | **PASS** |
| `6.6` | Thu hồi QR giữ lịch sử, chặn split tiếp | `QA-06-06` | `qr_revoked=true`, `BATCH_REVOKED` | Đạt | `revoke_material_batch_qr` | **PASS** |
| `6.7` | Giữ nguyên thực tế Production `382,5 kg` gộp, `0/4` net unknown | `QA-06-07` | Không bịa chứng từ, `verified_carbon_credit=false` | Đạt | `tests/unit/phase6-carbon-audit.test.ts` | **PASS** |

**Tỷ lệ PASS:** **`7/7` (`100%`)**, `0` FAIL, `0` BLOCKED.

## 2. Hướng dẫn chủ dự án bấm thử
1. Mở `/carbon` → xác nhận hiển thị `382,5 kg` gộp, cảnh báo **Chưa đủ dữ liệu tính phát thải ròng (0/4)** và nhãn **không phải tín chỉ carbon đã kiểm định**. **[ ] Đạt / [ ] Chưa đạt**
2. Mở `/phuong-phap-tinh` → kiểm tra hiển thị hệ số và phiên bản `AGC-CO2E-2026.1`. **[ ] Đạt / [ ] Chưa đạt**

## 3. Kết luận cuối
- **Kết luận: `GO` cho Phase 6.**
