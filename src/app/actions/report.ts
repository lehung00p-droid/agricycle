"use server";

import { createClient } from "@/lib/supabase/server";
import { reportSchema, firstError } from "@/lib/validation";
import { friendlyDbError, type ActionResult } from "@/lib/action-result";
import { logger } from "@/lib/logger";

export async function reportListing(input: unknown): Promise<ActionResult> {
  const parsed = reportSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { ok: false, error: "Vui lòng đăng nhập để báo cáo." };
  const v = parsed.data;
  const { error } = await supabase.from("reports").insert({
    reporter_id: data.user.id,
    listing_id: v.listingId ?? null,
    reported_user_id: v.reportedUserId ?? null,
    reason: v.reason,
    details: v.details || null,
  });
  if (error) {
    logger.error("report.insert", error);
    return { ok: false, error: friendlyDbError(error.message) };
  }
  return { ok: true };
}
