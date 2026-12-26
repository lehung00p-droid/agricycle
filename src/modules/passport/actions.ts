"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { friendlyDbError, type ActionResult } from "@/lib/action-result";
import { firstError } from "@/lib/validation";

const batchSchema = z.object({
  originRegion: z.string().trim().min(2).max(100),
  harvestDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày thu hoạch không hợp lệ"),
  quantityKg: z.coerce.number().positive(),
  categoryId: z.string().uuid().nullable().optional(),
  listingId: z.string().uuid().nullable().optional(),
  moisturePct: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().min(0).max(100).nullable()),
  qualityGrade: z.string().trim().max(40).optional().default(""),
  reusePathway: z.string().trim().max(120).optional().default(""),
});

const eventSchema = z.object({
  batchId: z.string().uuid(),
  eventType: z.enum(["harvested", "collected", "quality_checked", "ordered", "dispatched", "delivered", "processed"]),
  locationRegion: z.string().trim().max(120).optional().default(""),
  note: z.string().trim().max(500).optional().default(""),
});

export async function createMaterialBatch(input: unknown): Promise<ActionResult<{ id: string; batchCode: string }>> {
  const parsed = batchSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const supabase = await createClient();
  const v = parsed.data;
  const { data, error } = await supabase.rpc("create_material_batch", {
    p_origin_region: v.originRegion,
    p_harvest_date: v.harvestDate,
    p_quantity_kg: v.quantityKg,
    p_category_id: v.categoryId || null,
    p_listing_id: v.listingId || null,
    p_organization_id: null,
    p_moisture_pct: v.moisturePct,
    p_quality_grade: v.qualityGrade || null,
    p_reuse_pathway: v.reusePathway || null,
  });
  const row = Array.isArray(data) ? data[0] : data;
  if (error || !row) return { ok: false, error: friendlyDbError(error?.message) };
  revalidatePath("/farmer/batches");
  return { ok: true, data: { id: row.id as string, batchCode: row.batch_code as string } };
}

export async function appendCustodyEvent(input: unknown): Promise<ActionResult<{ hash: string }>> {
  const parsed = eventSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const supabase = await createClient();
  const v = parsed.data;
  const { data, error } = await supabase.rpc("append_custody_event", {
    p_batch_id: v.batchId,
    p_event_type: v.eventType,
    p_location_region: v.locationRegion || null,
    p_details: v.note ? { note: v.note } : {},
  });
  if (error || !data) return { ok: false, error: friendlyDbError(error?.message) };
  revalidatePath("/farmer/batches");
  return { ok: true, data: { hash: data as string } };
}
