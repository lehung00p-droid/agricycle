# Thẻ Mô hình AI (AI Model Cards — Phase 5)

- **Nhà cung cấp hỗ trợ (server-only):** Gemini (`AI_PROVIDER=gemini`, `GEMINI_MODEL`), OpenAI (`AI_PROVIDER=openai`, `OPENAI_MODEL`), hoặc `unconfigured` (chỉ hiển thị thống kê DB thật).
- **Nhãn minh bạch:** Mọi phản hồi AI đều gắn `source: 'ai_unverified'`, `verified: false`.
- **Giới hạn & bảo vệ:**
  - Timeout `30s`, ánh xạ HTTP `429` → `AI_RATE_LIMITED`.
  - Không log API key, không log prompt gốc chứa PII.
  - Ảnh đầu vào kiểm tra magic bytes thật (chặn script đổi đuôi), giới hạn `3 MB` sau giải mã, và bóc tách EXIF/GPS JPEG (`stripJpegExif`) trước khi gửi lên provider.
  - Không suy đoán độ ẩm nếu người dùng không tự khai trong văn bản.
  - Trợ lý chuỗi cung ứng chỉ đọc, chặn prompt injection, chặn truy cập chéo tenant và chặn lệnh tự đặt hàng/thanh toán (`src/modules/ai/guardrails.ts`).
- **Biến cấu hình (chỉ tên biến):** `AI_PROVIDER`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `OPENAI_API_KEY`, `OPENAI_MODEL`, `AI_DAILY_USER_LIMIT`, `AI_DAILY_ORG_LIMIT`.
