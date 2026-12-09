import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_BYTES } from "@/lib/validation";

export class ImageError extends Error {}

/** Kiểm tra MIME/dung lượng gốc và nén về JPEG tối đa 1600px, chất lượng ~0.82 (chạy ở trình duyệt). */
export async function compressImage(file: File, maxSide = 1600, quality = 0.82): Promise<Blob> {
  if (!(ALLOWED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    throw new ImageError("Chỉ chấp nhận ảnh JPG, PNG hoặc WebP.");
  }
  if (file.size > 25 * 1024 * 1024) throw new ImageError("Ảnh quá lớn (tối đa 25 MB trước khi nén).");

  const bitmap = await createImageBitmap(file).catch(() => {
    throw new ImageError("Không đọc được ảnh. Hãy thử ảnh khác.");
  });
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new ImageError("Trình duyệt không hỗ trợ xử lý ảnh.");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close?.();

  const blob: Blob | null = await new Promise((res) => canvas.toBlob(res, "image/jpeg", quality));
  if (!blob) throw new ImageError("Không thể nén ảnh.");
  if (blob.size > MAX_IMAGE_BYTES) throw new ImageError("Ảnh sau khi nén vẫn lớn hơn 5 MB.");
  return blob;
}
