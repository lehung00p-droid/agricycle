# Báo cáo Nghiệm thu — Phase 8 (Kiểm thử, hiệu năng và phát hành)

> Ngày nghiệm thu: **2027-01-01**  
> Nguồn đối chiếu: `08-Kiem-thu-hieu-nang-phat-hanh.md` & `08-Nghiem-thu-Phase-8.md`  
> Nhánh kiểm định: **`feature/p8-release-ops-hardening`** (tách từ `main` @ `731fb98`)

## 1. Bảng truy vết yêu cầu (`8.1` → `8.7` vs `QA-08-01` → `QA-08-07`)

| ID | Tiêu chí | Ca kiểm thử | Expected | Actual | Bằng chứng | Verdict |
|---|---|---|---|---|---|---|
| `8.1` | Ứng viên release, migration order, env names only | `QA-08-01` | Đủ 27 migration, `SECRET_PII_SCAN=CLEAN` | Đạt | `docs/RELEASE_CHECKLIST.md` | **PASS** |
| `8.2` | Test matrix đầy đủ (unit/SQL/build/E2E) | `QA-08-02` | Pass 100% suite cục bộ & E2E public live | Đạt | `docs/TEST_REPORT.md` | **PASS** |
| `8.3` | Integrity/security, RLS 100%, `0` npm vuln, `REQUIRE_ADMIN_MFA` | `QA-08-03` | `73/73` RLS, `ERROR_COUNT=0`, `0 vuln` | Đạt | `tests/unit/phase8-observability-release.test.ts` | **PASS** |
| `8.4` | Baseline hiệu năng thực đo 3 vòng trên live | `QA-08-04` | Số thật p50/max, không bịa Lighthouse | Đạt | `docs/PERFORMANCE_REPORT.md` | **PASS** |
| `8.5` | Log redaction + `x-request-id` trên `/healthz` + runbook | `QA-08-05` | Ẩn secret/PII, header `x-request-id` có mặt | Đạt | `src/lib/logger.ts`, `src/app/healthz/route.ts`, `docs/INCIDENT_RUNBOOK.md` | **PASS** |
| `8.6` | Diễn tập restore sạch 27 migration + rollback plan | `QA-08-06` | `73/73` RLS, `0` tồn âm | Đạt | `tests/sql/phase8-restore-integrity.test.ts`, `docs/ROLLBACK_PLAN.md` | **PASS** |
| `8.7` | Go/No-Go checklist & đồng bộ `docs/OPERATIONS.md` | `QA-08-07` | Đóng `BUG-010`, ghi rõ các mục chưa xác minh | Đạt | `docs/OPERATIONS.md`, `docs/RELEASE_CHECKLIST.md` | **PASS** |

## 2. Kết luận cuối
- **Kết luận: `GO` cho Phase 8** (COD-only; tiếp tục giữ nguyên `PAYMENT_PROVIDER=none`).
