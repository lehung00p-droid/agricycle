import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabaseKey, getSupabaseUrl } from "@/lib/env";

/** Supabase client cho Server Component / Server Action / Route Handler (theo phiên người dùng). */
export function createClient() {
  const cookieStore = cookies();
  return createServerClient(getSupabaseUrl(), getSupabaseKey(), {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Gọi từ Server Component: middleware đã làm mới phiên, bỏ qua.
        }
      },
    },
  });
}
