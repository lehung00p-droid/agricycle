"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { friendlyDbError, type ActionResult } from "@/lib/action-result";
import { firstError } from "@/lib/validation";

const verifySchema = z.object({
  orgId: z.string().uuid(),
  status: z.enum(["verified", "rejected", "pending", "unverified"]),
});

export async function verifyOrganizationAction(input: unknown): Promise<ActionResult> {
  const parsed = verifySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_verify_organization", {
    p_org_id: parsed.data.orgId,
    p_status: parsed.data.status,
  });
  if (error) return { ok: false, error: friendlyDbError(error.message) };
  await supabase.rpc("admin_log_action", {
    p_action: "organization.verification_updated",
    p_target_type: "organization",
    p_target_id: parsed.data.orgId,
    p_details: { status: parsed.data.status },
  });
  revalidatePath("/admin/organizations");
  revalidatePath("/organizations");
  return { ok: true };
}
