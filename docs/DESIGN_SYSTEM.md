# Hệ thống Thiết kế AgriCycle (Phase 7)

- **Chủ đề:** *AgriCycle Precision Circularity* — xanh rừng (`#153e35` / `#164d41`), nền kem sạch, hỗ trợ đầy đủ **Light / Dark** (`agri-theme` cookie) và **song ngữ `VI / EN`** (`src/lib/i18n/catalog.ts`, `1.730` khóa không trùng).
- **Responsive (`360px` → `1440px`):** `.ledger` tự động chuyển 1 cột dưới `640px`, `.chip` cho phép xuống dòng gọn trên mobile (đóng `BUG-014`), `.table-scroll` cuộn ngang nội bộ không đẩy tràn trang.
- **Accessibility:** `.skip-link`, semantic `<main>` / `<header>` / `<footer>`, `aria-live="polite"` cho thông báo ngoại tuyến và `@media (prefers-reduced-motion: reduce)`.
