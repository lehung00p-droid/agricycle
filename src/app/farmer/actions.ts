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

  const { data, error } = await supabase
    .from("listings")
    .insert({
      farmer_id: uid,
      category_id: v.categoryId ?? null,
      title: v.title,
      description: v.description || null,
      price: v.price,
      unit: v.unit,
      stock: v.stock,
      region: v.region || null,
      status: v.status,
      image_url: v.imagePaths[0] ?? null,
    })
    .select("id")
    .single();
  if (error || !data) {
    logger.error("listing.create", error);
    return { ok: false, error: friendlyDbError(error?.message) };
  }
  if (v.imagePaths.length > 0) {
    const { error: imgErr } = await supabase
      .from("listing_images")
      .insert(v.imagePaths.map((path, position) => ({ listing_id: data.id, path, position })));
    if (imgErr) logger.error("listing.images", imgErr);
  }
  revalidatePath("/browse");
  revalidatePath("/farmer/listings");
  return { ok: true, data: { id: data.id as string } };
}

export async function updateListing(id: string, input: unknown): Promise<ActionResult> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, error: "Tin đăng không hợp lệ." };
  const parsed = listingSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const auth = await requireFarmer();
  if ("error" in auth) return { ok: false, error: auth.error as string };
  const { supabase, uid } = auth;
  const v = parsed.data;
  if (!validatePaths(v.imagePaths, uid)) return { ok: false, error: "Ảnh không hợp lệ." };

  const { data: updated, error } = await supabase
    .from("listings")
    .update({
      category_id: v.categoryId ?? null,
      title: v.title,
      description: v.description || null,
      price: v.price,
      unit: v.unit,
      stock: v.stock,
      region: v.region || null,
      status: v.status,
      image_url: v.imagePaths[0] ?? null,
    })
    .eq("id", id)
    .select("id");
  if (error) {
    logger.error("listing.update", error);
    return { ok: false, error: friendlyDbError(error.message) };
  }
  if (!updated || updated.length === 0) return { ok: false, error: "Không tìm thấy tin đăng hoặc bạn không có quyền sửa." };

  // Đồng bộ ảnh: xóa ảnh không còn dùng (cả file trong storage), thêm ảnh mới
  const { data: old } = await supabase.from("listing_images").select("path").eq("listing_id", id);
  const oldPaths = (old ?? []).map((r) => r.path as string);
  const removed = oldPaths.filter((p) => !v.imagePaths.includes(p));
  await supabase.from("listing_images").delete().eq("listing_id", id);
  if (v.imagePaths.length > 0) {
    await supabase.from("listing_images").insert(v.imagePaths.map((path, position) => ({ listing_id: id, path, position })));
  }
  if (removed.length > 0) await supabase.storage.from("listings").remove(removed);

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
