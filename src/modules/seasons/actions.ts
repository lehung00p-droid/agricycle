"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { friendlyDbError, type ActionResult } from "@/lib/action-result";
import { firstError } from "@/lib/validation";

const forecastSchema = z
  .object({
    title: z.string().trim().min(3, "Tiêu đề tối thiểu 3 ký tự").max(150),
    categoryId: z.string().uuid().optional().or(z.literal("")),
    region: z.string().trim().min(2, "Vui lòng chọn hoặc nhập khu vực").max(100),
    lat: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().min(8).max(23.5).nullable()),
    lng: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().min(102).max(117).nullable()),
    harvestMonthStart: z.coerce.number().int().min(1).max(12),
    harvestMonthEnd: z.coerce.number().int().min(1).max(12),
    seasonLabel: z.string().trim().max(80).optional().default(""),
    projectedKg: z.coerce.number().positive("Sản lượng dự kiến phải lớn hơn 0").max(100_000_000),
    dataStatus: z.enum(["declared", "projected"]).default("projected"),
    notes: z.string().trim().max(500).optional().default(""),
  })
  .refine((v) => (v.lat === null) === (v.lng === null), {
    message: "Cần đủ cả vĩ độ và kinh độ hoặc bỏ trống cả hai.",
  });

export async function createSeasonalForecastAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = forecastSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const supabase = await createClient();
  const v = parsed.data;
  const { data, error } = await supabase.rpc("create_seasonal_forecast", {
    p_title: v.title,
    p_category_id: v.categoryId || null,
    p_region: v.region,
    p_lat: v.lat,
    p_lng: v.lng,
    p_month_start: v.harvestMonthStart,
    p_month_end: v.harvestMonthEnd,
    p_season_label: v.seasonLabel || null,
    p_projected_kg: v.projectedKg,
    p_data_status: v.dataStatus,
    p_notes: v.notes || null,
  });
  if (error || !data) return { ok: false, error: friendlyDbError(error?.message) };
  revalidatePath("/seasons");
  return { ok: true, data: { id: data as string } };
}
