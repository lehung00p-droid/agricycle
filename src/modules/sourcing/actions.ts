"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { friendlyDbError, type ActionResult } from "@/lib/action-result";
import { firstError } from "@/lib/validation";
import { normalizeBulkTiers } from "@/lib/pricing";
import {
  buildConsolidationPlan,
  compareProcurementOptions,
  matchSupplyCandidates,
  type ConsolidationPlanResult,
  type ConsolidationStrategy,
  type MatchedCandidate,
  type ProcurementOptionTco,
  type SourcingListingCandidate,
} from "./matcher";

const searchSchema = z.object({
  categoryId: z.string().uuid().optional().or(z.literal("")),
  keyword: z.string().trim().max(100).optional().default(""),
  targetKg: z.coerce.number().positive("Khối lượng cần mua phải lớn hơn 0").max(10_000_000),
  maxMoisturePct: z.preprocess(
    (v) => (v === "" || v == null ? null : v),
    z.coerce.number().min(0).max(100).nullable()
  ),
  targetPricePerKg: z.preprocess(
    (v) => (v === "" || v == null ? null : v),
    z.coerce.number().min(1).max(100_000_000).nullable()
  ),
  region: z.string().trim().max(100).optional().default(""),
  harvestWindow: z.string().trim().max(80).optional().default(""),
  destLat: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().min(8).max(23.5).nullable()),
  destLng: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().min(102).max(117).nullable()),
  strategy: z.enum(["lowest_landed_cost", "lowest_material_cost", "fewest_stops"]).default("lowest_landed_cost"),
});

export interface SourcingSearchResponse {
  matches: MatchedCandidate[];
  plan: ConsolidationPlanResult;
  options: ProcurementOptionTco[];
}

export async function runSourcingSearch(input: unknown): Promise<ActionResult<SourcingSearchResponse>> {
  const parsed = searchSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const v = parsed.data;

  const supabase = await createClient();
  let q = supabase
    .from("listings")
    .select(
      "id, farmer_id, title, price, unit, stock, region, image_url, category_id, min_order_qty, moisture_pct, packaging_type, harvest_window, bulk_tiers, area_lat, area_lng, organizations(name, slug, verification_status), categories(name, slug, weight_per_unit_kg)"
    )
    .eq("status", "active")
    .gt("stock", 0)
    .limit(200);

  if (v.categoryId) q = q.eq("category_id", v.categoryId);

  const { data, error } = await q;
  if (error) return { ok: false, error: friendlyDbError(error.message) };

  const candidates: SourcingListingCandidate[] = (data ?? []).map((row) => {
    const org = row.organizations as unknown as { name?: string; verification_status?: string } | null;
    const cat = row.categories as unknown as { name?: string; slug?: string; weight_per_unit_kg?: Record<string, number> } | null;
    return {
      id: String(row.id),
      farmerId: String(row.farmer_id),
      title: String(row.title),
      price: Number(row.price),
      unit: String(row.unit),
      stock: Number(row.stock),
      region: (row.region as string | null) ?? null,
      imageUrl: (row.image_url as string | null) ?? null,
      categoryId: (row.category_id as string | null) ?? null,
      categoryName: cat?.name ?? null,
      categorySlug: cat?.slug ?? null,
      weightPerUnitKg: cat?.weight_per_unit_kg ?? null,
      minOrderQty: Math.max(1, Number(row.min_order_qty ?? 1)),
      moisturePct: row.moisture_pct != null ? Number(row.moisture_pct) : null,
      packagingType: (row.packaging_type as string | null) ?? null,
      harvestWindow: (row.harvest_window as string | null) ?? null,
      bulkTiers: normalizeBulkTiers(row.bulk_tiers),
      verifiedOrg: org?.verification_status === "verified",
      orgName: org?.name ?? null,
      areaLat: row.area_lat != null ? Number(row.area_lat) : null,
      areaLng: row.area_lng != null ? Number(row.area_lng) : null,
    };
  });

  const query = {
    categoryId: v.categoryId || null,
    keyword: v.keyword || null,
    targetKg: v.targetKg,
    maxMoisturePct: v.maxMoisturePct,
    targetPricePerKg: v.targetPricePerKg,
    region: v.region || null,
    harvestWindow: v.harvestWindow || null,
    destinationCoord:
      v.destLat !== null && v.destLng !== null ? { lat: v.destLat, lng: v.destLng } : null,
  };

  return {
    ok: true,
    data: {
      matches: matchSupplyCandidates(candidates, query),
      plan: buildConsolidationPlan(candidates, query, v.strategy as ConsolidationStrategy),
      options: compareProcurementOptions(candidates, query),
    },
  };
}

const savePlanSchema = z.object({
  title: z.string().trim().min(3, "Tên kế hoạch tối thiểu 3 ký tự").max(150),
  categoryId: z.string().uuid().nullable().optional(),
  targetKg: z.coerce.number().positive(),
  deliveryRegion: z.string().trim().max(120).optional().default(""),
  logisticsVnd: z.coerce.number().min(0).nullable().optional(),
  handlingVnd: z.coerce.number().min(0).optional().default(0),
  items: z
    .array(
      z.object({
        listing_id: z.string().uuid(),
        allocated_qty: z.coerce.number().int().min(1).max(100_000),
      })
    )
    .min(1, "Kế hoạch chưa có dòng phân bổ nào")
    .max(30),
});

export async function saveConsolidationPlanAction(input: unknown): Promise<ActionResult<{ planId: string }>> {
  const parsed = savePlanSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const supabase = await createClient();
  const v = parsed.data;
  const { data, error } = await supabase.rpc("save_consolidation_plan", {
    p_title: v.title,
    p_category_id: v.categoryId ?? null,
    p_target_kg: v.targetKg,
    p_delivery_region: v.deliveryRegion || null,
    p_logistics_vnd: v.logisticsVnd ?? null,
    p_handling_vnd: v.handlingVnd,
    p_items: v.items,
  });
  if (error || !data) return { ok: false, error: friendlyDbError(error?.message) };
  revalidatePath("/sourcing");
  return { ok: true, data: { planId: data as string } };
}
