import { z } from "zod";
import { PHONE_RE } from "@/lib/validation";

export const demandSchema = z.object({
  title: z.string().trim().min(3, "Tên tối thiểu 3 ký tự").max(150),
  categoryId: z.string().uuid().nullable().optional(),
  quantityKg: z.coerce.number().positive("Khối lượng phải lớn hơn 0"),
  maxMoisturePct: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().min(0).max(100).nullable()),
  targetPricePerKg: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().int().positive().nullable()),
  deliveryRegion: z.string().trim().max(100).optional().default(""),
  neededBy: z.string().trim().optional().or(z.literal("")),
  visibility: z.enum(["public", "org_only", "private"]).default("public"),
  description: z.string().trim().max(3000).optional().default(""),
});

export const createRfqSchema = z.object({
  listingId: z.string().uuid(),
  qty: z.coerce.number().int().min(1).max(100000),
  targetPrice: z.coerce.number().int().min(1).max(1_000_000_000),
  deliveryMethod: z.enum(["ship", "pickup"]).default("ship"),
  note: z.string().trim().max(2000).optional().default(""),
});

export const rfqOfferSchema = z.object({
  rfqId: z.string().uuid(),
  unitPrice: z.coerce.number().int().min(1).max(1_000_000_000),
  qty: z.coerce.number().int().min(1).max(100000),
  shippingFee: z.coerce.number().int().min(0).max(100_000_000).default(0),
  validHours: z.coerce.number().int().min(1).max(336).default(72),
  note: z.string().trim().max(1000).optional().default(""),
});

export const convertRfqSchema = z.object({
  rfqId: z.string().uuid(),
  fullName: z.string().trim().min(2).max(100),
  phone: z.string().trim().regex(PHONE_RE, "Số điện thoại không hợp lệ"),
  address: z.string().trim().max(255).default(""),
  paymentMethod: z.enum(["cod", "payos"]).default("cod"),
});
