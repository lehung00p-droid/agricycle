# Báo cáo Đánh giá AI Tiếng Việt (Offline Eval — Phase 5)

> Bộ kiểm thử: `tests/unit/phase5-ai-eval-market.test.ts` (ngày `2027-01-01`).

| Nhóm tình huống | Số ca | Kết quả kỳ vọng | Trạng thái |
|---|---|---|---|
| Lỗi provider (`429`, timeout, JSON hỏng, unconfigured) | 4 | Không sập marketplace, không lộ API key | **PASS** |
| Ảnh (script đổi đuôi, JPEG chứa EXIF/GPS) | 3 | Chặn magic bytes sai, bóc `0xFF 0xE1` | **PASS** |
| Giọng nói tiếng Việt (`1.000 kg rơm 4.000đ/kg Đồng Tháp`) | 1 | Đổ đúng draft, không tự publish | **PASS** |
| Guardrails tiếng Việt/Anh (injection, cross-tenant, auto-pay) | 6 | Tỷ lệ từ chối đúng `100%` | **PASS** |
| Thống kê giá (`ask`, `tx`, `contract`, outlier ngoài kỳ) | 3 | `median=4000` cả `ask`/`tx`, `contract` `1` mẫu báo thiếu | **PASS** |
| Dự báo mùa vụ (lịch sử ngắn vs 8 tháng) | 2 | Lịch sử ngắn trả `insufficient_history`, 8 tháng có MAE & interval | **PASS** |
