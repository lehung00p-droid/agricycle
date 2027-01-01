"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { friendlyDbError, type ActionResult } from "@/lib/action-result";
import { firstError } from "@/lib/validation";

const planSchema = z.object({
  orgId: z.string().uuid(),
  slug: z.string().min(1),
  title: z.string().trim().min(3).max(160),
  periodType: z.enum(["monthly", "quarterly"]),
  periodStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  periodEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  targetKg: z.coerce.number().positive().max(100_000_000),
  budgetLimitVnd: z.coerce.number().int().min(0).max(100_000_000_000),
  backupSuppliers: z.string().trim().max(1000).optional(),
});

const contractSchema = z.object({
  buyerOrgId: z.string().uuid(),
  slug: z.string().min(1),
  title: z.string().trim().min(3).max(160),
  totalQuantityKg: z.coerce.number().positive().max(100_000_000),
  agreedUnitPriceVnd: z.coerce.number().int().positive().max(1_000_000_000),
});

const verifSchema = z.object({
  orgId: z.string().uuid(),
  slug: z.string().min(1),
  documentRef: z.string().trim().min(4).max(200),
});

const savedSearchSchema = z.object({
  name: z.string().trim().min(2).max(100),
  filters: z.record(z.string(), z.unknown()),
});

export async function createProcurementPlan(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = planSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const supabase = await createClient();
  const v = parsed.data;
  const { data, error } = await supabase.rpc("create_procurement_plan", {
    p_org_id: v.orgId,
    p_title: v.title,
    p_category_id: null,
    p_period_type: v.periodType,
    p_period_start: v.periodStart,
    p_period_end: v.periodEnd,
    p_target_kg: v.targetKg,
    p_budget_limit_vnd: v.budgetLimitVnd,
    p_backup_suppliers: v.backupSuppliers || null,
  });
  if (error || !data) return { ok: false, error: friendlyDbError(error?.message) };
  revalidatePath(`/organizations/${v.slug}`);
  return { ok: true, data: { id: data as string } };
}

export async function approveProcurementPlan(planId: string, slug: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("approve_procurement_plan", { p_plan_id: planId });
  if (error) return { ok: false, error: friendlyDbError(error.message) };
  revalidatePath(`/organizations/${slug}`);
  return { ok: true };
}

export async function createSupplyContract(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = contractSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const supabase = await createClient();
  const v = parsed.data;
  const { data, error } = await supabase.rpc("create_supply_contract", {
    p_buyer_org_id: v.buyerOrgId,
    p_title: v.title,
    p_total_quantity_kg: v.totalQuantityKg,
    p_agreed_unit_price_vnd: v.agreedUnitPriceVnd,
    p_plan_id: null,
    p_seller_org_id: null,
    p_seller_id: null,
    p_attachment_refs: [],
  });
  if (error || !data) return { ok: false, error: friendlyDbError(error?.message) };
  revalidatePath(`/organizations/${v.slug}`);
  return { ok: true, data: { id: data as string } };
}

export async function submitOrgVerificationDocs(input: unknown): Promise<ActionResult> {
  const parsed = verifSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const supabase = await createClient();
  const v = parsed.data;
  const { error } = await supabase.rpc("submit_org_verification", {
    p_org_id: v.orgId,
    p_document_refs: [v.documentRef],
  });
  if (error) return { ok: false, error: friendlyDbError(error.message) };
  revalidatePath(`/organizations/${v.slug}`);
  return { ok: true };
}

export async function saveSearchFilter(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = savedSearchSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: "Vui lòng đăng nhập." };
  const { data, error } = await supabase
    .from("saved_searches")
    .insert({ user_id: auth.user.id, name: parsed.data.name, filters: parsed.data.filters })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: friendlyDbError(error?.message) };
  revalidatePath("/browse");
  return { ok: true, data: { id: data.id as string } };
}
