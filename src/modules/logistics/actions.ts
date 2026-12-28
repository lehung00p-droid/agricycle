"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { friendlyDbError, type ActionResult } from "@/lib/action-result";
import { firstError } from "@/lib/validation";

const hubSchema = z.object({
  name: z.string().trim().min(2).max(120),
  region: z.string().trim().min(2).max(100),
  areaLat: z.coerce.number().min(8).max(23.5),
  areaLng: z.coerce.number().min(102).max(117),
  capacityTons: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().positive().nullable()),
  acceptedCategories: z.array(z.string().trim().max(50)).max(20).default([]),
});

const shipmentSchema = z.object({
  orderItemId: z.string().uuid(),
  carrierName: z.string().trim().max(120).optional().default(""),
  trackingCode: z.string().trim().max(80).optional().default(""),
  vehicleClass: z.enum(["motorbike", "van_1t", "truck_2_5t", "truck_8t", "container_20t"]).default("truck_2_5t"),
  estimatedDistanceKm: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().min(0).nullable()),
  distanceMethod: z.enum(["haversine_straight_line", "road_route"]).default("haversine_straight_line"),
  estimatedCostVnd: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().int().min(0).nullable()),
  status: z.enum(["scheduled", "picked_up", "in_transit", "delivered", "exception"]).default("scheduled"),
  quoteType: z.enum(["estimated_straight_line", "carrier_actual_quote"]).optional().default("estimated_straight_line"),
  actualQuoteVnd: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().int().min(0).nullable()).optional().default(null),
  pickupStopsCount: z.coerce.number().int().min(1).max(50).optional().default(1),
  cargoVolumeM3: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().min(0).nullable()).optional().default(null),
});

export async function createCollectionHub(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = hubSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: "Vui lòng đăng nhập." };
  const v = parsed.data;
  const { data, error } = await supabase
    .from("collection_hubs")
    .insert({
      created_by: auth.user.id,
      name: v.name,
      region: v.region,
      area_lat: Math.round(v.areaLat * 10) / 10,
      area_lng: Math.round(v.areaLng * 10) / 10,
      capacity_tons: v.capacityTons,
      accepted_categories: v.acceptedCategories,
      verified: false,
    })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: friendlyDbError(error?.message) };
  revalidatePath("/logistics");
  revalidatePath("/browse");
  return { ok: true, data: { id: data.id as string } };
}

export async function upsertShipment(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = shipmentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const supabase = await createClient();
  const v = parsed.data;
  const { data, error } = await supabase.rpc("upsert_shipment", {
    p_order_item_id: v.orderItemId,
    p_carrier_name: v.carrierName || null,
    p_tracking_code: v.trackingCode || null,
    p_vehicle_class: v.vehicleClass,
    p_distance_km: v.estimatedDistanceKm,
    p_distance_method: v.distanceMethod,
    p_cost_vnd: v.estimatedCostVnd,
    p_status: v.status,
    p_quote_type: v.quoteType,
    p_actual_quote_vnd: v.actualQuoteVnd,
    p_pickup_stops_count: v.pickupStopsCount,
    p_cargo_volume_m3: v.cargoVolumeM3,
  });
  if (error || !data) return { ok: false, error: friendlyDbError(error?.message) };
  revalidatePath("/farmer/orders");
  revalidatePath("/profile/orders");
  return { ok: true, data: { id: data as string } };
}
