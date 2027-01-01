"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { friendlyDbError, type ActionResult } from "@/lib/action-result";
import { firstError } from "@/lib/validation";

const carrierSchema = z.object({
  name: z.string().trim().min(2).max(120),
  serviceRegions: z.array(z.string().trim().min(1).max(80)).max(34).default([]),
  operatingHours: z.string().trim().max(120).optional().default(""),
});

const vehicleSchema = z.object({
  carrierId: z.string().uuid(),
  plateCode: z.string().trim().min(4).max(30),
  vehicleClass: z.enum(["motorbike", "van_1t", "truck_2_5t", "truck_8t", "container_20t"]).default("truck_2_5t"),
  maxPayloadKg: z.coerce.number().positive(),
  maxVolumeM3: z.coerce.number().positive(),
});

const hubMoveSchema = z.object({
  hubId: z.string().uuid(),
  direction: z.enum(["in", "out"]),
  quantityKg: z.coerce.number().positive(),
  batchCode: z.string().trim().max(40).optional().default(""),
  note: z.string().trim().max(400).optional().default(""),
});

const appointmentSchema = z.object({
  hubId: z.string().uuid(),
  direction: z.enum(["dropoff", "pickup"]),
  expectedKg: z.coerce.number().positive(),
  scheduledStart: z.string().min(10),
  scheduledEnd: z.string().min(10),
  note: z.string().trim().max(400).optional().default(""),
});

const podSchema = z.object({
  tripId: z.string().uuid(),
  idempotencyKey: z.string().trim().min(8).max(100),
  weighbridgeKg: z.coerce.number().min(0),
  acceptedKg: z.coerce.number().min(0),
  rejectedKg: z.coerce.number().min(0).default(0),
  actualDistanceKm: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().min(0).nullable()).optional().default(null),
  distanceSource: z.enum(["road_provider", "odometer_verified"]).default("odometer_verified"),
  qrCodeRef: z.string().trim().max(80).optional().default(""),
  note: z.string().trim().max(500).optional().default(""),
});

export async function createCarrierProfileAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = carrierSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_carrier_profile", {
    p_name: parsed.data.name,
    p_service_regions: parsed.data.serviceRegions,
    p_accepted_categories: [],
    p_operating_hours: parsed.data.operatingHours || null,
    p_organization_id: null,
  });
  if (error || !data) return { ok: false, error: friendlyDbError(error?.message) };
  revalidatePath("/logistics");
  return { ok: true, data: { id: data as string } };
}

export async function registerCarrierVehicleAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = vehicleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("register_carrier_vehicle", {
    p_carrier_id: parsed.data.carrierId,
    p_plate_code: parsed.data.plateCode,
    p_vehicle_class: parsed.data.vehicleClass,
    p_max_payload_kg: parsed.data.maxPayloadKg,
    p_max_volume_m3: parsed.data.maxVolumeM3,
    p_accepted_categories: [],
  });
  if (error || !data) return { ok: false, error: friendlyDbError(error?.message) };
  revalidatePath("/logistics");
  return { ok: true, data: { id: data as string } };
}

export async function recordHubStockMovementAction(input: unknown): Promise<ActionResult<{ balanceKg: number }>> {
  const parsed = hubMoveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("record_hub_stock_movement", {
    p_hub_id: parsed.data.hubId,
    p_direction: parsed.data.direction,
    p_quantity_kg: parsed.data.quantityKg,
    p_category_id: null,
    p_batch_code: parsed.data.batchCode || null,
    p_note: parsed.data.note || null,
  });
  if (error || data === null || data === undefined) return { ok: false, error: friendlyDbError(error?.message) };
  revalidatePath("/logistics");
  return { ok: true, data: { balanceKg: Number(data) } };
}

export async function bookHubAppointmentAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = appointmentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("book_hub_appointment", {
    p_hub_id: parsed.data.hubId,
    p_direction: parsed.data.direction,
    p_expected_kg: parsed.data.expectedKg,
    p_scheduled_start: parsed.data.scheduledStart,
    p_scheduled_end: parsed.data.scheduledEnd,
    p_note: parsed.data.note || null,
  });
  if (error || !data) return { ok: false, error: friendlyDbError(error?.message) };
  revalidatePath("/logistics");
  return { ok: true, data: { id: data as string } };
}

export async function recordTripPodAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = podSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("record_trip_pod", {
    p_trip_id: parsed.data.tripId,
    p_idempotency_key: parsed.data.idempotencyKey,
    p_weighbridge_kg: parsed.data.weighbridgeKg,
    p_accepted_kg: parsed.data.acceptedKg,
    p_rejected_kg: parsed.data.rejectedKg,
    p_actual_distance_km: parsed.data.actualDistanceKm,
    p_distance_source: parsed.data.distanceSource,
    p_pod_photo_ref: null,
    p_qr_code_ref: parsed.data.qrCodeRef || null,
    p_note: parsed.data.note || null,
  });
  if (error || !data) return { ok: false, error: friendlyDbError(error?.message) };
  revalidatePath("/logistics");
  return { ok: true, data: { id: data as string } };
}
