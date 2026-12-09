import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { getSupabaseUrl } from "@/lib/env";

/**
 * Client dùng service_role: BỎ QUA RLS. Chỉ dùng trong route handler / server action
 * cho việc hệ thống (webhook thanh toán, tra email người nhận thông báo, xóa tài khoản).
 * Không bao giờ import vào code chạy ở trình duyệt.
 */
export function hasServiceRole(): boolean {
  return Boolean((process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim());
}

export function createAdminClient() {
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY chưa được cấu hình");
  return createSupabaseClient(getSupabaseUrl(), key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
