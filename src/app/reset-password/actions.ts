"use server";

import { createClient } from "@/lib/supabase/server";
import { assertPasswordNotBreached } from "@/lib/password-breach";
import { firstError, resetSchema } from "@/lib/validation";
import type { ActionResult } from "@/lib/action-result";

export async function resetPassword(input: unknown): Promise<ActionResult> {
  const parsed = resetSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) {
    return {
      ok: false,
      error: "Không thể đặt lại mật khẩu. Liên kết có thể đã hết hạn, hãy yêu cầu liên kết mới.",
    };
  }

  const breach = await assertPasswordNotBreached(parsed.data.password);
  if (!breach.ok) return { ok: false, error: breach.error };

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    return {
      ok: false,
      error: "Không thể đặt lại mật khẩu. Liên kết có thể đã hết hạn, hãy yêu cầu liên kết mới.",
    };
  }
  return { ok: true };
}
