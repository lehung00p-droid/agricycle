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

export const MAX_AI_RAW_IMAGE_BYTES = 10 * 1024 * 1024; // Accept phone photos up to 10 MB before compression
export const TARGET_AI_BINARY_BYTES = 650 * 1024; // ~870 KB after base64 — safely under 1 MB & 3 MB limits
export const MAX_AI_EDGE_PX = 1280;

export function computeTargetDimensions(
  width: number,
  height: number,
  maxEdge = MAX_AI_EDGE_PX
): { width: number; height: number } {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return { width: maxEdge, height: maxEdge };
  }
  const longest = Math.max(width, height);
  if (longest <= maxEdge) {
    return { width: Math.round(width), height: Math.round(height) };
  }
  const ratio = maxEdge / longest;
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
  };
}

export function estimateDataUrlBinaryBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(",");
  if (comma === -1) return 0;
  const b64 = dataUrl.slice(comma + 1);
  const padding = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((b64.length * 3) / 4) - padding);
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("IMAGE_READ_FAILED"));
    };
    reader.onerror = () => reject(new Error("IMAGE_READ_FAILED"));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("IMAGE_DECODE_FAILED"));
    img.src = src;
  });
}

/**
 * Resizes and compresses a JPEG/PNG/WebP photo in the browser so phone uploads
 * (1 MB–4 MB+) fit comfortably inside Next.js Server Action limits before hitting Gemini.
 */
export async function compressImageFileToDataUrl(
  file: File
): Promise<{ dataUrl: string; originalBytes: number; compressedBytes: number }> {
  const originalBytes = file.size;
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("UNSUPPORTED_IMAGE_TYPE");
  }
  if (originalBytes > MAX_AI_RAW_IMAGE_BYTES) {
    throw new Error("IMAGE_TOO_LARGE");
  }

  const rawDataUrl = await readAsDataUrl(file);
  const rawBinary = estimateDataUrlBinaryBytes(rawDataUrl);
  if (rawBinary <= TARGET_AI_BINARY_BYTES && originalBytes <= TARGET_AI_BINARY_BYTES) {
    return { dataUrl: rawDataUrl, originalBytes, compressedBytes: rawBinary };
  }

  const img = await loadImage(rawDataUrl);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("CANVAS_UNAVAILABLE");
  }

  const scales = [MAX_AI_EDGE_PX, 1024, 800, 640];
  const qualities = [0.82, 0.68, 0.54, 0.42];

  let bestUrl = rawDataUrl;
  let bestBytes = rawBinary;

  for (const edge of scales) {
    const dims = computeTargetDimensions(img.naturalWidth || img.width, img.naturalHeight || img.height, edge);
    canvas.width = dims.width;
    canvas.height = dims.height;
    ctx.clearRect(0, 0, dims.width, dims.height);
    ctx.drawImage(img, 0, 0, dims.width, dims.height);

    for (const q of qualities) {
      const candidate = canvas.toDataURL("image/jpeg", q);
      const bytes = estimateDataUrlBinaryBytes(candidate);
      if (bytes < bestBytes) {
        bestUrl = candidate;
        bestBytes = bytes;
      }
      if (bytes <= TARGET_AI_BINARY_BYTES) {
        return { dataUrl: candidate, originalBytes, compressedBytes: bytes };
      }
    }
  }

  if (bestBytes > TARGET_AI_BINARY_BYTES * 2) {
    throw new Error("IMAGE_COMPRESS_LIMIT");
  }
  return { dataUrl: bestUrl, originalBytes, compressedBytes: bestBytes };
}
