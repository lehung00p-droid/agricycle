"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { friendlyDbError, type ActionResult } from "@/lib/action-result";
import { firstError } from "@/lib/validation";

const flagSchema = z.object({
  key: z.string().regex(/^[a-z0-9._-]+$/).min(3).max(80),
  enabled: z.boolean(),
});

export async function toggleFeatureFlagAction(input: unknown): Promise<ActionResult> {
  const parsed = flagSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_feature_flag", {
    p_key: parsed.data.key,
    p_enabled: parsed.data.enabled,
  });
  if (error) return { ok: false, error: friendlyDbError(error.message) };
  revalidatePath("/admin/system");
  return { ok: true };
}
