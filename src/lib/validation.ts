import { z } from "zod";

export const PHONE_RE = /^(0|\+84)\d{9,10}$/;
export const UNITS = ["kg", "tấn", "bó", "trái", "bao", "thùng", "cuộn", "m³"] as const;
export const CURRENT_POLICY_VERSION = "2026.1-draft";
export const MAX_ORDER_QTY = 100_000;
export const MAX_IMAGES = 6;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export const bulkTierInputSchema = z.object({
  min_qty: z.coerce.number({ error: "Số lượng bậc giá không hợp lệ" }).int("Số lượng bậc giá phải là số nguyên").min(2, "Bậc giá sỉ áp dụng từ 2 đơn vị trở lên").max(MAX_ORDER_QTY, `Bậc giá sỉ tối đa ${MAX_ORDER_QTY.toLocaleString("vi-VN")} đơn vị`),
  unit_price: z.coerce.number({ error: "Đơn giá sỉ không hợp lệ" }).int("Đơn giá sỉ phải là số nguyên").min(1, "Đơn giá sỉ phải lớn hơn 0").max(1_000_000_000),
});

const phone = z.string().trim().regex(PHONE_RE, "Số điện thoại không hợp lệ (VD: 0901234567)");
const fullName = z.string().trim().min(2, "Họ tên tối thiểu 2 ký tự").max(100, "Họ tên tối đa 100 ký tự");

export const passwordSchema = z
  .string()
  .min(8, "Mật khẩu tối thiểu 8 ký tự")
  .max(72, "Mật khẩu tối đa 72 ký tự")
  .regex(/[A-Za-z]/, "Mật khẩu cần có chữ cái")
  .regex(/\d/, "Mật khẩu cần có chữ số");

export const registerSchema = z.object({
  role: z.enum(["buyer", "farmer"]),
  fullName,
  phone,
  email: z.string().trim().toLowerCase().pipe(z.email("Email không hợp lệ")),
  password: passwordSchema,
  consent: z.literal(true, { error: "Bạn cần đồng ý Điều khoản và Chính sách bảo mật" }),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Email không hợp lệ")),
  password: z.string().min(1, "Vui lòng nhập mật khẩu"),
});

export const forgotSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Email không hợp lệ")),
});

export const resetSchema = z
  .object({ password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Mật khẩu nhập lại không khớp" });

export const profileSchema = z.object({
  fullName,
  phone,
  hideOnLeaderboard: z.boolean().default(false),
});

export const addressSchema = z.object({
  fullName,
  phone,
  addressLine: z.string().trim().min(5, "Địa chỉ tối thiểu 5 ký tự").max(255),
  province: z.string().trim().max(100).optional().or(z.literal("")),
  isDefault: z.boolean().default(false),
});

export const listingSchema = z.object({
  lat: z.number().min(8).max(23.5).nullish(),
  lng: z.number().min(102).max(117).nullish(),
  shareArea: z.boolean().default(false),
  title: z.string().trim().min(3, "Tên tối thiểu 3 ký tự").max(150, "Tên tối đa 150 ký tự"),
  description: z.string().trim().max(5000, "Mô tả tối đa 5000 ký tự").optional().default(""),
  categoryId: z.string().uuid("Danh mục không hợp lệ").nullable().optional(),
  price: z.coerce.number({ error: "Giá không hợp lệ" }).int("Giá phải là số nguyên").min(1, "Giá phải lớn hơn 0").max(1_000_000_000),
  unit: z.enum(UNITS),
  stock: z.coerce.number({ error: "Tồn kho không hợp lệ" }).int("Tồn kho phải là số nguyên").min(0, "Tồn kho không âm").max(10_000_000),
  region: z.string().trim().max(100).optional().default(""),
  status: z.enum(["active", "hidden"]).default("active"),
  minOrderQty: z.coerce.number({ error: "MOQ không hợp lệ" }).int("MOQ phải là số nguyên").min(1, "MOQ tối thiểu 1").max(MAX_ORDER_QTY, `MOQ tối đa ${MAX_ORDER_QTY.toLocaleString("vi-VN")} đơn vị`).default(1),
  moisturePct: z.preprocess(
    (v) => (v === "" || v === undefined || v === null ? null : v),
    z.coerce.number({ error: "Độ ẩm không hợp lệ" }).min(0, "Độ ẩm từ 0 đến 100%").max(100, "Độ ẩm từ 0 đến 100%").nullable()
  ).default(null),
  impurityPct: z.preprocess(
    (v) => (v === "" || v === undefined || v === null ? null : v),
    z.coerce.number({ error: "Tạp chất không hợp lệ" }).min(0, "Tạp chất từ 0 đến 100%").max(100, "Tạp chất từ 0 đến 100%").nullable()
  ).default(null),
  unitWeightKgOverride: z.preprocess(
    (v) => (v === "" || v === undefined || v === null ? null : v),
    z.coerce.number({ error: "Khối lượng kiện không hợp lệ" }).positive("Khối lượng kiện phải lớn hơn 0").max(100_000).nullable()
  ).default(null),
  harvestDate: z.string().trim().regex(/^(\d{4}-\d{2}-\d{2})?$/, "Ngày thu hoạch không hợp lệ").optional().default(""),
  availableUntil: z.string().trim().regex(/^(\d{4}-\d{2}-\d{2})?$/, "Thời hạn bán không hợp lệ").optional().default(""),
  storageMethod: z.enum(["", "dry_covered", "open_air", "silo", "baled_wrapped", "cold_storage", "other"]).optional().default(""),
  qualityGrade: z.enum(["", "A", "B", "C", "ungraded"]).optional().default(""),
  packagingType: z.string().trim().max(80, "Quy cách đóng gói tối đa 80 ký tự").optional().default(""),
  harvestWindow: z.string().trim().max(100, "Thời gian thu hoạch tối đa 100 ký tự").optional().default(""),
  bulkTiers: z.array(bulkTierInputSchema).max(10, "Tối đa 10 bậc giá sỉ").default([]),
  imagePaths: z.array(z.string().min(3).max(300)).max(MAX_IMAGES, `Tối đa ${MAX_IMAGES} ảnh`).default([]),
}).refine(v => (v.lat == null) === (v.lng == null) && (!v.shareArea || v.lat != null),
  { message: "Nhập đủ vĩ độ và kinh độ hoặc bỏ cả hai và tắt chia sẻ khu vực." })
  .refine(v => {
    const seen = new Set<number>();
    for (const t of v.bulkTiers) {
      if (t.unit_price > v.price || seen.has(t.min_qty)) return false;
      seen.add(t.min_qty);
    }
    return true;
  }, { message: "Bậc giá sỉ phải có số lượng không trùng và đơn giá không cao hơn giá niêm yết." });

export const checkoutSchema = z.object({
  fullName,
  phone,
  address: z.string().trim().max(255),
  note: z.string().trim().max(500).optional().default(""),
  deliveryMethod: z.enum(["ship", "pickup"]),
  paymentMethod: z.enum(["cod", "mock", "payos", "vnpay"]),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
  expectedTotal: z.coerce.number().int().min(0).optional(),
  items: z
    .array(z.object({ listingId: z.string().uuid(), quantity: z.coerce.number().int().min(1).max(MAX_ORDER_QTY) }))
    .min(1, "Giỏ hàng trống")
    .max(50),
}).refine((v) => v.deliveryMethod === "pickup" || v.address.length >= 5, {
  path: ["address"],
  message: "Địa chỉ tối thiểu 5 ký tự",
});

export const reviewSchema = z.object({
  orderItemId: z.string().uuid(),
  rating: z.coerce.number().int().min(1, "Chọn từ 1 đến 5 sao").max(5, "Chọn từ 1 đến 5 sao"),
  comment: z.string().trim().max(1000, "Nhận xét tối đa 1000 ký tự").optional().default(""),
});

export const reportSchema = z.object({
  listingId: z.string().uuid().optional(),
  reportedUserId: z.string().uuid().optional(),
  reason: z.string().trim().min(3, "Nêu lý do (tối thiểu 3 ký tự)").max(100),
  details: z.string().trim().max(2000).optional().default(""),
}).refine((v) => v.listingId || v.reportedUserId, { message: "Thiếu đối tượng báo cáo" });

export const categorySchema = z.object({
  name: z.string().trim().min(2).max(100),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Slug chỉ gồm a-z, 0-9 và dấu gạch ngang"),
  description: z.string().trim().max(500).optional().default(""),
  co2eFactor: z.coerce.number().min(0, "Hệ số không âm").max(100),
  weights: z.record(z.string(), z.coerce.number().positive()).default({}),
  isActive: z.boolean().default(true),
});

export const orderStatusSchema = z.object({
  itemId: z.string().uuid(),
  status: z.enum(["confirmed", "shipping", "completed", "cancelled"]),
});

export const privacyRequestSchema = z.object({
  requestType: z.enum(["access", "export", "rectify", "restrict", "object", "delete", "withdraw_consent"]),
  details: z.string().trim().max(2000, "Nội dung yêu cầu tối đa 2000 ký tự").optional().default(""),
});

/** Gom lỗi zod thành một câu tiếng Việt cho UI. */
export function firstError(err: z.ZodError): string {
  return err.issues[0]?.message ?? "Dữ liệu không hợp lệ";
}
