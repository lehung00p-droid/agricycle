import { z } from "zod";
import { MAX_ORDER_QTY, UNITS } from "@/lib/validation";
import { INVITE_ROLES, ORG_ROLES, ORG_TYPES } from "./types";

export const createOrgSchema = z.object({
  name: z.string().trim().min(2, "Tên tổ chức tối thiểu 2 ký tự").max(120, "Tên tổ chức tối đa 120 ký tự"),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Slug chỉ gồm a-z, 0-9 và dấu gạch ngang")
    .min(3, "Slug tối thiểu 3 ký tự")
    .max(80, "Slug tối đa 80 ký tự"),
  orgType: z.enum(ORG_TYPES),
  taxCode: z.string().trim().max(40).optional().or(z.literal("")),
  region: z.string().trim().max(100).optional().or(z.literal("")),
  description: z.string().trim().max(2000).optional().or(z.literal("")),
});

export const updateOrgSchema = createOrgSchema.omit({ slug: true, orgType: true }).extend({
  orgId: z.string().uuid(),
});

export const inviteMemberSchema = z.object({
  orgId: z.string().uuid(),
  email: z.string().trim().toLowerCase().pipe(z.email("Email không hợp lệ")),
  role: z.enum(INVITE_ROLES),
});

export const updateMemberRoleSchema = z.object({
  orgId: z.string().uuid(),
  userId: z.string().uuid(),
  role: z.enum(ORG_ROLES),
});

export const bulkTierSchema = z.object({
  min_qty: z.coerce.number().int().min(2).max(MAX_ORDER_QTY),
  unit_price: z.coerce.number().int().min(1).max(1_000_000_000),
});

export const csvListingRowSchema = z
  .object({
    title: z.string().trim().min(3, "Tên tối thiểu 3 ký tự").max(150, "Tên tối đa 150 ký tự"),
    description: z.string().trim().max(5000).optional().default(""),
    price: z.coerce.number().int().min(1, "Giá phải lớn hơn 0").max(1_000_000_000),
    unit: z.enum(UNITS),
    stock: z.coerce.number().int().min(0, "Tồn kho không âm").max(10_000_000),
    region: z.string().trim().max(100).optional().default(""),
    min_order_qty: z.coerce
      .number()
      .int("MOQ phải là số nguyên")
      .min(1, "MOQ tối thiểu 1")
      .max(MAX_ORDER_QTY, `MOQ tối đa ${MAX_ORDER_QTY.toLocaleString("vi-VN")} đơn vị`)
      .default(1),
    moisture_pct: z.preprocess(
      (v) => (v === "" || v === undefined || v === null ? null : v),
      z.coerce.number().min(0).max(100).nullable()
    ),
    packaging_type: z.string().trim().max(80).optional().default(""),
    harvest_window: z.string().trim().max(100).optional().default(""),
    status: z.enum(["active", "hidden"]).default("active"),
    bulk_tiers: z.array(bulkTierSchema).max(10, "Tối đa 10 bậc giá sỉ").default([]),
  })
  .refine(
    (v) => {
      const seen = new Set<number>();
      for (const tier of v.bulk_tiers) {
        if (tier.unit_price > v.price || seen.has(tier.min_qty)) return false;
        seen.add(tier.min_qty);
      }
      return true;
    },
    { message: "Cấu hình giá sỉ bậc thang (bulk_tiers) không hợp lệ." }
  );

export type CsvListingRow = z.infer<typeof csvListingRowSchema>;
