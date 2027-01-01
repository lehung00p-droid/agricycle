import { parseDataUrl } from "./schemas";

export const MAX_DECODED_IMAGE_BYTES = 3 * 1024 * 1024; // 3 MB hard server cap

export type ImageGuardResult =
  | {
      ok: true;
      sanitizedDataUrl: string;
      mimeType: "image/jpeg" | "image/png" | "image/webp";
      bytes: number;
      exifStripped: boolean;
    }
  | {
      ok: false;
      code: "IMAGE_INVALID_FORMAT" | "IMAGE_TOO_LARGE" | "IMAGE_MAGIC_MISMATCH";
    };

function hasJpegMagic(buf: Uint8Array): boolean {
  return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
}

function hasPngMagic(buf: Uint8Array): boolean {
  return (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  );
}

function hasWebpMagic(buf: Uint8Array): boolean {
  return (
    buf.length >= 12 &&
    buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 && // RIFF
    buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50   // WEBP
  );
}

/**
 * Strips JPEG APP1 (EXIF/GPS/XMP) and APP13 metadata segments so private farm GPS
 * coordinates are never forwarded to external AI providers.
 */
export function stripJpegExif(buf: Uint8Array): { data: Uint8Array; stripped: boolean } {
  if (!hasJpegMagic(buf)) return { data: buf, stripped: false };
  const chunks: Uint8Array[] = [buf.subarray(0, 2)]; // SOI
  let offset = 2;
  let stripped = false;

  while (offset + 1 < buf.length) {
    if (buf[offset] !== 0xff) {
      chunks.push(buf.subarray(offset));
      break;
    }
    const marker = buf[offset + 1];
    // Start of Scan (SOS) or EOI -> copy remainder untouched
    if (marker === 0xda || marker === 0xd9) {
      chunks.push(buf.subarray(offset));
      break;
    }
    // Standalone markers without length
    if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd8)) {
      chunks.push(buf.subarray(offset, offset + 2));
      offset += 2;
      continue;
    }
    if (offset + 3 >= buf.length) {
      chunks.push(buf.subarray(offset));
      break;
    }
    const segLen = (buf[offset + 2] << 8) | buf[offset + 3];
    if (segLen < 2 || offset + 2 + segLen > buf.length) {
      chunks.push(buf.subarray(offset));
      break;
    }
    // Drop APP1 (0xE1: EXIF/GPS/XMP) and APP13 (0xED: IPTC)
    if (marker === 0xe1 || marker === 0xed) {
      stripped = true;
      offset += 2 + segLen;
      continue;
    }
    chunks.push(buf.subarray(offset, offset + 2 + segLen));
    offset += 2 + segLen;
  }

  if (!stripped) return { data: buf, stripped: false };
  const total = chunks.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return { data: out, stripped: true };
}

/**
 * Server-side binary guard for AI images: checks MIME, real magic bytes (blocks renamed scripts),
 * decoded byte size, and strips JPEG EXIF/GPS metadata before sending upstream.
 */
export function validateAndSanitizeAiImage(dataUrl: string): ImageGuardResult {
  const parsed = parseDataUrl(dataUrl);
  if (!parsed) return { ok: false, code: "IMAGE_INVALID_FORMAT" };

  let buf: Buffer;
  try {
    buf = Buffer.from(parsed.base64, "base64");
  } catch {
    return { ok: false, code: "IMAGE_INVALID_FORMAT" };
  }
  if (buf.length === 0) return { ok: false, code: "IMAGE_INVALID_FORMAT" };
  if (buf.length > MAX_DECODED_IMAGE_BYTES) return { ok: false, code: "IMAGE_TOO_LARGE" };

  const mime = parsed.mimeType as "image/jpeg" | "image/png" | "image/webp";
  const magicOk =
    (mime === "image/jpeg" && hasJpegMagic(buf)) ||
    (mime === "image/png" && hasPngMagic(buf)) ||
    (mime === "image/webp" && hasWebpMagic(buf));

  if (!magicOk) {
    return { ok: false, code: "IMAGE_MAGIC_MISMATCH" };
  }

  if (mime === "image/jpeg") {
    const { data, stripped } = stripJpegExif(buf);
    const outB64 = Buffer.from(data).toString("base64");
    return {
      ok: true,
      sanitizedDataUrl: `data:image/jpeg;base64,${outB64}`,
      mimeType: mime,
      bytes: data.length,
      exifStripped: stripped,
    };
  }

  return {
    ok: true,
    sanitizedDataUrl: dataUrl,
    mimeType: mime,
    bytes: buf.length,
    exifStripped: false,
  };
}
