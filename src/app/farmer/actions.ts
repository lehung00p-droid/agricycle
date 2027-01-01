"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { listingSchema, firstError } from "@/lib/validation";
import { friendlyDbError, type ActionResult } from "@/lib/action-result";
import { logger } from "@/lib/logger";

async function requireFarmer() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { supabase, error: "Vui lòng đăng nhập." as const };
  const { data: profile } = await supabase.from("users").select("role, is_locked").eq("id", data.user.id).maybeSingle();
  if (!profile || profile.is_locked || !["farmer", "admin"].includes(profile.role as string)) {
    return { supabase, error: "Chỉ tài khoản nông dân mới đăng bán được." as const };
  }
  return { supabase, uid: data.user.id };
}

function validatePaths(paths: string[], uid: string): boolean {
  // Ảnh phải nằm trong thư mục của chính người dùng, không có ký tự lạ
  return paths.every((p) => p.startsWith(`${uid}/`) && /^[\w-]+\/[\w-]+\.(jpg|jpeg|png|webp)$/i.test(p));
}

export async function createListing(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = listingSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const auth = await requireFarmer();
  if ("error" in auth) return { ok: false, error: auth.error as string };
  const { supabase, uid } = auth;
  const v = parsed.data;
  if (!validatePaths(v.imagePaths, uid)) return { ok: false, error: "Ảnh không hợp lệ." };

  const { data, error } = await supabase.rpc("create_listing", {
    p_fields: {
      category_id: v.categoryId ?? null,
      title: v.title,
      description: v.description || null,
      price: v.price,
      unit: v.unit,
      stock: v.stock,
      lat: v.lat ?? null, lng: v.lng ?? null, share_area: v.shareArea,
      region: v.region || null,
      status: v.status,
      min_order_qty: v.minOrderQty,
      moisture_pct: v.moisturePct,
      impurity_pct: v.impurityPct,
      unit_weight_kg_override: v.unitWeightKgOverride,
      harvest_date: v.harvestDate || null,
      available_until: v.availableUntil || null,
      storage_method: v.storageMethod || null,
      quality_grade: v.qualityGrade || null,
      packaging_type: v.packagingType || null,
      harvest_window: v.harvestWindow || null,
      bulk_tiers: v.bulkTiers,
    },
    p_images: v.imagePaths,
  });
  if (error || !data) {
    logger.error("listing.create", error);
    return { ok: false, error: friendlyDbError(error?.message) };
  }
  revalidatePath("/browse");
  revalidatePath("/farmer/listings");
  return { ok: true, data: { id: data as string } };
}

export async function updateListing(id: string, input: unknown, expected?: string): Promise<ActionResult> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, error: "Tin đăng không hợp lệ." };
  const parsed = listingSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const auth = await requireFarmer();
  if ("error" in auth) return { ok: false, error: auth.error as string };
  const { supabase, uid } = auth;
  const v = parsed.data;
  if (!validatePaths(v.imagePaths, uid)) return { ok: false, error: "Ảnh không hợp lệ." };

  if (!expected) return { ok: false, error: "Vui lòng tải lại tin trước khi chỉnh sửa." };
  const { error } = await supabase.rpc("edit_listing", {
    p_id: id,
    p_expected: expected,
    p_fields: {
      category_id: v.categoryId ?? null,
      title: v.title,
      description: v.description || null,
      price: v.price,
      unit: v.unit,
      stock: v.stock,
      lat: v.lat ?? null, lng: v.lng ?? null, share_area: v.shareArea,
      region: v.region || null,
      status: v.status,
      min_order_qty: v.minOrderQty,
      moisture_pct: v.moisturePct,
      impurity_pct: v.impurityPct,
      unit_weight_kg_override: v.unitWeightKgOverride,
      harvest_date: v.harvestDate || null,
      available_until: v.availableUntil || null,
      storage_method: v.storageMethod || null,
      quality_grade: v.qualityGrade || null,
      packaging_type: v.packagingType || null,
      harvest_window: v.harvestWindow || null,
      bulk_tiers: v.bulkTiers,
    },
    p_images: v.imagePaths,
  });
  if (error) return { ok: false, error: friendlyDbError(error.message) };
  // Object cleanup must check other references outside this transaction.

  revalidatePath("/browse");
  revalidatePath(`/browse/${id}`);
  revalidatePath("/farmer/listings");
  return { ok: true };
}

export async function setListingStatus(id: string, status: "active" | "hidden" | "deleted"): Promise<ActionResult> {
  if (!/^[0-9a-f-]{36}$/i.test(id) || !["active", "hidden", "deleted"].includes(status)) {
    return { ok: false, error: "Yêu cầu không hợp lệ." };
  }
  const auth = await requireFarmer();
  if ("error" in auth) return { ok: false, error: auth.error as string };
  const { data, error } = await auth.supabase.from("listings").update({ status }).eq("id", id).select("id");
  if (error) return { ok: false, error: friendlyDbError(error.message) };
  if (!data || data.length === 0) return { ok: false, error: "Không tìm thấy tin đăng hoặc bạn không có quyền." };
  revalidatePath("/browse");
  revalidatePath("/farmer/listings");
  return { ok: true };
}
