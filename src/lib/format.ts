const TZ = "Asia/Ho_Chi_Minh";

export function formatVND(n: number): string {
  return new Intl.NumberFormat("vi-VN").format(Math.round(n)) + " đ";
}

export function formatKg(n: number, digits = 1): string {
  return new Intl.NumberFormat("vi-VN", { maximumFractionDigits: digits }).format(n);
}

export function formatDateTime(d: string | Date): string {
  return new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: TZ }).format(new Date(d));
}

export function formatDate(d: string | Date): string {
  return new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeZone: TZ }).format(new Date(d));
}

export function shortId(id: string): string {
  return id.slice(0, 8).toUpperCase();
}

/** Bỏ dấu tiếng Việt + chữ thường, khớp với f_unaccent/lower trong DB. */
export function normalizeSearch(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

/** Escape ký tự đặc biệt của mẫu ILIKE/LIKE và cú pháp PostgREST. */
export function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, (m) => "\\" + m).replace(/[,()]/g, " ");
}
