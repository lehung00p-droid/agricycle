import { z } from "zod";

export const MAX_IMAGE_DATA_URL_BYTES = 2_400_000; // ~1.8 MB binary max after base64 (safely under 3mb action bodySizeLimit)
const ALLOWED_IMAGE_URI = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export const imageDataUrlSchema = z
  .string()
  .max(MAX_IMAGE_DATA_URL_BYTES, "Ảnh vượt quá giới hạn 4 MB.")
  .refine((v) => ALLOWED_IMAGE_URI.test(v), "Chỉ hỗ trợ ảnh JPEG, PNG hoặc WebP.");

export const analyzeInputSchema = z.object({
  description: z.string().trim().min(5, "Mô tả tối thiểu 5 ký tự.").max(1500),
  region: z.string().trim().max(100).optional().default(""),
  categoryId: z.string().uuid().optional().or(z.literal("")),
  imageDataUrl: imageDataUrlSchema.optional().or(z.literal("")),
  locale: z.enum(["vi", "en"]).default("vi"),
});

export const draftInputSchema = z.object({
  material: z.string().trim().min(3, "Nhập tên phụ phẩm tối thiểu 3 ký tự.").max(200),
  region: z.string().trim().max(100).optional().default(""),
  quantity: z.string().trim().max(60).optional().default(""),
  moisturePct: z.string().trim().max(20).optional().default(""),
  packaging: z.string().trim().max(100).optional().default(""),
  locale: z.enum(["vi", "en"]).default("vi"),
});

export const assistantInputSchema = z.object({
  question: z.string().trim().min(5, "Câu hỏi tối thiểu 5 ký tự.").max(1200),
  locale: z.enum(["vi", "en"]).default("vi"),
});

export const byproductOutputSchema = z.object({
  materialName: z.string().trim().min(1).max(160),
  suggestedCategorySlug: z.string().trim().max(80).nullable().default(null),
  confidenceNote: z.enum(["low", "medium", "high"]).default("medium"),
  estimatedMoistureRangePct: z.string().trim().max(60).nullable().default(null),
  qualityObservations: z.array(z.string().trim().min(1).max(240)).max(8).default([]),
  reusePathways: z.array(z.string().trim().min(1).max(200)).max(8).default([]),
  handlingTips: z.array(z.string().trim().min(1).max(240)).max(8).default([]),
  estimatedYieldNote: z.string().trim().max(240).nullable().default(null),
});

export const listingDraftOutputSchema = z.object({
  title: z.string().trim().min(3).max(150),
  description: z.string().trim().min(10).max(2500),
  suggestedUnit: z.enum(["kg", "tấn", "bó", "trái", "bao", "thùng"]).default("kg"),
  packagingSuggestion: z.string().trim().max(120).nullable().default(null),
  reusePathways: z.array(z.string().trim().min(1).max(160)).max(6).default([]),
  qualityChecklist: z.array(z.string().trim().min(1).max(200)).max(6).default([]),
});

export const assistantOutputSchema = z.object({
  answer: z.string().trim().min(5).max(3000),
  keyPoints: z.array(z.string().trim().min(1).max(240)).max(8).default([]),
  nextActions: z.array(z.string().trim().min(1).max(200)).max(6).default([]),
  disclaimer: z.string().trim().min(1).max(400).default("Gợi ý tham khảo từ AI — vui lòng đối chiếu thực tế trước khi giao dịch."),
});

export function parseDataUrl(dataUrl: string): { mimeType: string; base64: string } | null {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m) return null;
  return { mimeType: m[1], base64: m[2] };
}
