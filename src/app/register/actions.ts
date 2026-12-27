"use server";

import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { getSiteUrl } from "@/lib/env";
import { assertPasswordNotBreached } from "@/lib/password-breach";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";
import { firstError, registerSchema } from "@/lib/validation";
import type { ActionResult } from "@/lib/action-result";

export async function registerAccount(
  input: unknown
): Promise<ActionResult<{ hasSession: boolean }>> {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };

  const ip = clientIp(await headers());
  const rl = await checkRateLimit(`register:${ip}`, 10, 60_000);
  if (!rl.ok) {
    return { ok: false, error: "Quá nhiều yêu cầu. Vui lòng thử lại sau." };
  }

  const v = parsed.data;
  const breach = await assertPasswordNotBreached(v.password);
  if (!breach.ok) return { ok: false, error: breach.error };

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signUp({
      email: v.email,
      password: v.password,
      options: {
        data: { full_name: v.fullName, phone: v.phone, role: v.role, consent: "true" },
        emailRedirectTo: `${getSiteUrl()}/auth/callback?next=/dashboard`,
      },
    });
    if (error) {
      return { ok: false, error: "Không thể xác thực. Kiểm tra thông tin và thử lại." };
    }
    return { ok: true, data: { hasSession: Boolean(data.session) } };
  } catch {
    return { ok: false, error: "Không thể kết nối máy chủ. Vui lòng thử lại sau." };
  }
}
