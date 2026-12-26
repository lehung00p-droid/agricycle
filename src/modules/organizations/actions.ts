"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { friendlyDbError, type ActionResult } from "@/lib/action-result";
import { firstError } from "@/lib/validation";
import { logger } from "@/lib/logger";
import { createOrgSchema, inviteMemberSchema, updateMemberRoleSchema, updateOrgSchema } from "./schemas";
import { parseAndValidateListingCsv, type CsvPreviewResult } from "./csv";

export async function createOrganization(input: unknown): Promise<ActionResult<{ id: string; slug: string }>> {
  const parsed = createOrgSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: "Vui lòng đăng nhập." };
  if (!(await checkRateLimit(`org-create:${auth.user.id}`, 5, 60_000)).ok) {
    return { ok: false, error: "Bạn thao tác quá nhanh. Vui lòng thử lại sau." };
  }
  const v = parsed.data;
  const { data, error } = await supabase.rpc("create_organization", {
    p_name: v.name,
    p_slug: v.slug,
    p_org_type: v.orgType,
    p_tax_code: v.taxCode || null,
    p_region: v.region || null,
    p_description: v.description || null,
  });
  if (error || !data) {
    logger.warn("org.create_failed", { code: error?.code });
    return { ok: false, error: error?.code === "23505" ? "Slug tổ chức đã tồn tại." : friendlyDbError(error?.message) };
  }
  revalidatePath("/organizations");
  revalidatePath("/dashboard");
  return { ok: true, data: { id: data as string, slug: v.slug } };
}

export async function updateOrganization(input: unknown, slug: string): Promise<ActionResult> {
  const parsed = updateOrgSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const supabase = await createClient();
  const v = parsed.data;
  const { error } = await supabase.rpc("update_organization", {
    p_org_id: v.orgId,
    p_name: v.name,
    p_tax_code: v.taxCode || null,
    p_region: v.region || null,
    p_description: v.description || null,
  });
  if (error) return { ok: false, error: friendlyDbError(error.message) };
  revalidatePath(`/organizations/${slug}`);
  revalidatePath("/organizations");
  return { ok: true };
}

export async function requestOrgVerification(orgId: string, slug: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("request_org_verification", { p_org_id: orgId });
  if (error) return { ok: false, error: friendlyDbError(error.message) };
  revalidatePath(`/organizations/${slug}`);
  return { ok: true };
}

export async function inviteOrgMember(input: unknown, slug: string): Promise<ActionResult<{ token: string }>> {
  const parsed = inviteMemberSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user || !(await checkRateLimit(`org-invite:${auth.user.id}`, 10, 60_000)).ok) {
    return { ok: false, error: "Bạn thao tác quá nhanh. Vui lòng thử lại sau." };
  }
  const token = crypto.randomBytes(24).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(token, "utf8").digest("hex");
  const expiresAt = new Date(Date.now() + 7 * 86400_000).toISOString();
  const { error } = await supabase.rpc("invite_org_member", {
    p_org_id: parsed.data.orgId,
    p_email: parsed.data.email,
    p_role: parsed.data.role,
    p_token_hash: tokenHash,
    p_expires_at: expiresAt,
  });
  if (error) return { ok: false, error: friendlyDbError(error.message) };
  revalidatePath(`/organizations/${slug}`);
  return { ok: true, data: { token } };
}

export async function acceptOrgInvite(token: string): Promise<ActionResult<{ orgId: string }>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("accept_org_invitation", { p_token: token.trim() });
  if (error || !data) return { ok: false, error: friendlyDbError(error?.message) };
  revalidatePath("/organizations");
  revalidatePath("/dashboard");
  return { ok: true, data: { orgId: data as string } };
}

export async function changeOrgMemberRole(input: unknown, slug: string): Promise<ActionResult> {
  const parsed = updateMemberRoleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_org_member_role", {
    p_org_id: parsed.data.orgId,
    p_user_id: parsed.data.userId,
    p_role: parsed.data.role,
  });
  if (error) return { ok: false, error: friendlyDbError(error.message) };
  revalidatePath(`/organizations/${slug}`);
  return { ok: true };
}

export async function removeOrgMember(orgId: string, userId: string, slug: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_org_member", { p_org_id: orgId, p_user_id: userId });
  if (error) return { ok: false, error: friendlyDbError(error.message) };
  revalidatePath(`/organizations/${slug}`);
  revalidatePath("/organizations");
  return { ok: true };
}

export async function previewCsvListings(csvText: string): Promise<CsvPreviewResult> {
  return parseAndValidateListingCsv(csvText, 50);
}

export async function importCsvListings(orgId: string, slug: string, csvText: string): Promise<ActionResult<{ count: number }>> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: "Vui lòng đăng nhập." };
  if (!(await checkRateLimit(`csv-import:${auth.user.id}`, 5, 60_000)).ok) {
    return { ok: false, error: "Bạn thao tác quá nhanh. Vui lòng thử lại sau." };
  }
  const preview = parseAndValidateListingCsv(csvText, 50);
  if (preview.errors.length > 0 || preview.validRows.length === 0) {
    return { ok: false, error: preview.errors[0]?.message ?? "Không có dòng hợp lệ để nhập." };
  }
  const { data, error } = await supabase.rpc("bulk_create_listings", {
    p_org_id: orgId,
    p_rows: preview.validRows,
  });
  if (error) return { ok: false, error: friendlyDbError(error.message) };
  revalidatePath("/browse");
  revalidatePath(`/organizations/${slug}`);
  return { ok: true, data: { count: Array.isArray(data) ? data.length : preview.validRows.length } };
}

export async function toggleFavoriteSupplier(target: { farmerId?: string; organizationId?: string }): Promise<ActionResult<{ favorited: boolean }>> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: "Vui lòng đăng nhập." };
  const isOrg = Boolean(target.organizationId);
  const col = isOrg ? "organization_id" : "farmer_id";
  const val = isOrg ? target.organizationId! : target.farmerId!;
  if (!val) return { ok: false, error: "Dữ liệu không hợp lệ." };
  const { data: existing } = await supabase
    .from("favorite_suppliers")
    .select("id")
    .eq("buyer_id", auth.user.id)
    .eq(col, val)
    .maybeSingle();
  if (existing) {
    const { error } = await supabase.from("favorite_suppliers").delete().eq("id", existing.id);
    if (error) return { ok: false, error: friendlyDbError(error.message) };
    revalidatePath("/dashboard");
    return { ok: true, data: { favorited: false } };
  }
  const { error } = await supabase.from("favorite_suppliers").insert({
    buyer_id: auth.user.id,
    farmer_id: isOrg ? null : val,
    organization_id: isOrg ? val : null,
  });
  if (error) return { ok: false, error: friendlyDbError(error.message) };
  revalidatePath("/dashboard");
  return { ok: true, data: { favorited: true } };
}
