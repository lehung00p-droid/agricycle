# Báo cáo Nghiệm thu — Phase 5 (AI và dữ liệu thị trường)

> Ngày nghiệm thu: **2027-01-01**  
> Nguồn đối chiếu: `05-AI-va-du-lieu-thi-truong.md` & `05-Nghiem-thu-Phase-5.md`  
> Nhánh kiểm định: **`feature/p5-ai-market-data`** (tách từ `main` @ `7cc0a6f`)

## 1. Bảng truy vết yêu cầu (`5.1` → `5.7` vs `QA-05-01` → `QA-05-07`)

| ID | Tiêu chí | Ca kiểm thử | Expected | Actual | Bằng chứng | Verdict |
|---|---|---|---|---|---|---|
| `5.1` | Adapter AI (429, timeout, JSON lỗi, không lộ key) | `QA-05-01` | Mã lỗi chuẩn, không lộ secret | Đạt | `src/modules/ai/provider.ts`, `types.ts`, `actions.ts` | **PASS** |
| `5.2` | Kiểm MIME/magic bytes, 3 MB, bóc EXIF/GPS, không bịa độ ẩm | `QA-05-02` | Chặn script đổi đuôi, bóc APP1 EXIF | Đạt | `src/modules/ai/image-guard.ts` | **PASS** |
| `5.3` | Giọng nói tiếng Việt tạo nháp không tự đăng | `QA-05-03` | Parse đúng `1.000 kg`, `4.000đ/kg`, `Đồng Tháp` | Đạt | `src/modules/voice/parser.ts` | **PASS** |
| `5.4` | Trợ lý chống prompt injection, cross-tenant, auto-write/payment | `QA-05-04` | Chặn an toàn, không gọi write/payment | Đạt | `src/modules/ai/guardrails.ts` | **PASS** |
| `5.5` | Thống kê giá tách `ask`/`tx`/`contract`, outlier ngoài kỳ, thiếu mẫu | `QA-05-05` | Median `4000`, `1` mẫu báo thiếu | Đạt | `src/modules/prices/stats.ts` | **PASS** |
| `5.6` | Backtest theo thời gian, khoảng bất định, tách lớp dữ liệu & opt-out | `QA-05-06` | `insufficient_history` khi `<6` tháng, RLS opt-out đúng | Đạt | `src/modules/seasons/forecast.ts`, `market_alert_preferences` | **PASS** |
| `5.7` | Bộ eval tiếng Việt & bảng `ai_eval_runs` chỉ admin | `QA-05-07` | Refusal accuracy `100%`, chặn non-admin | Đạt | `docs/AI_EVAL_REPORT.md`, `tests/sql/phase5-ai-market-prefs.test.ts` | **PASS** |

**Tỷ lệ PASS:** **`7/7` (`100%`)**, `0` FAIL, `0` BLOCKED.

## 2. Hướng dẫn chủ dự án bấm thử
1. Mở `/ai` → xác nhận mọi kết quả đều gắn nhãn tham khảo AI, không tự đặt hàng/thanh toán khi hỏi trợ lý. **[ ] Đạt / [ ] Chưa đạt**
2. Mở `/prices` → kiểm tra hiển thị `Chưa đủ mẫu (< 2)` cho các nhóm thiếu dữ liệu. **[ ] Đạt / [ ] Chưa đạt**
3. Mở `/seasons` → xác nhận phân biệt dữ liệu tự khai báo, dự kiến mùa vụ và đã xác nhận. **[ ] Đạt / [ ] Chưa đạt**

## 3. Kết luận cuối
- **Kết luận: `GO` cho Phase 5.**
