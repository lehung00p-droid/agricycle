"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { categorySchema, firstError } from "@/lib/validation";
import { friendlyDbError, type ActionResult } from "@/lib/action-result";

const UUID = /^[0-9a-f-]{36}$/i;

async function requireAdmin() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  const { data: p } = await supabase.from("users").select("role, is_locked").eq("id", data.user.id).maybeSingle();
  if (!p || p.role !== "admin" || p.is_locked) return null;
  return { supabase, uid: data.user.id };
}

const DENIED: ActionResult = { ok: false, error: "Bạn không có quyền quản trị." };

export async function setUserLocked(userId: string, locked: boolean): Promise<ActionResult> {
  if (!UUID.test(userId)) return { ok: false, error: "Người dùng không hợp lệ." };
  const a = await requireAdmin();
  if (!a) return DENIED;
  if (userId === a.uid) return { ok: false, error: "Không thể tự khóa chính mình." };
  const { error } = await a.supabase.rpc("admin_set_user_locked", { p_user: userId, p_locked: locked });
  if (error) return { ok: false, error: friendlyDbError(error.message) };
  revalidatePath("/admin/users");
  return { ok: true };
}

export async function setListingStatus(listingId: string, status: "active" | "blocked"): Promise<ActionResult> {
  if (!UUID.test(listingId)) return { ok: false, error: "Tin không hợp lệ." };
  const a = await requireAdmin();
  if (!a) return DENIED;
  const { error } = await a.supabase.from("listings").update({ status }).eq("id", listingId);
  if (error) return { ok: false, error: friendlyDbError(error.message) };
  revalidatePath("/admin/listings");
  return { ok: true };
}

export async function resolveReport(reportId: string, status: "resolved" | "dismissed", blockListing = false): Promise<ActionResult> {
  if (!UUID.test(reportId)) return { ok: false, error: "Báo cáo không hợp lệ." };
  const a = await requireAdmin();
  if (!a) return DENIED;
  if (blockListing) {
    const { data: r } = await a.supabase.from("reports").select("listing_id").eq("id", reportId).maybeSingle();
    if (r?.listing_id) await a.supabase.from("listings").update({ status: "blocked" }).eq("id", r.listing_id as string);
  }
  const { error } = await a.supabase.from("reports").update({ status }).eq("id", reportId);
  if (error) return { ok: false, error: friendlyDbError(error.message) };
  revalidatePath("/admin/reports");
  return { ok: true };
}

export async function saveCategory(input: unknown, id?: string): Promise<ActionResult> {
  const parsed = categorySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  if (id && !UUID.test(id)) return { ok: false, error: "Danh mục không hợp lệ." };
  const a = await requireAdmin();
  if (!a) return DENIED;
  const v = parsed.data;
  const row = {
    name: v.name,
    slug: v.slug,
    description: v.description || null,
    co2e_factor_kg_per_kg: v.co2eFactor,
    weight_per_unit_kg: v.weights,
    is_active: v.isActive,
  };
  const { error } = id ? await a.supabase.from("categories").update(row).eq("id", id) : await a.supabase.from("categories").insert(row);
  if (error) return { ok: false, error: friendlyDbError(error.message) };
  revalidatePath("/admin/categories");
  revalidatePath("/phuong-phap-tinh");
  return { ok: true };
}
