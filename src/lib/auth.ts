import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import type { Role } from "@/lib/route-access";

export interface Profile {
  id: string;
  role: Role;
  full_name: string | null;
  phone: string | null;
  avatar_url: string | null;
  hide_on_leaderboard: boolean;
  is_locked: boolean;
}

export interface Session {
  user: User;
  profile: Profile;
}

/** Trả về phiên hiện tại (đã xác thực với máy chủ Auth) hoặc null. Không bao giờ ném lỗi. */
export async function getSession(): Promise<Session | null> {
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) return null;
    const { data: profile } = await supabase
      .from("users")
      .select("id, role, full_name, phone, avatar_url, hide_on_leaderboard, is_locked")
      .eq("id", data.user.id)
      .maybeSingle();
    return {
      user: data.user,
      profile: (profile as Profile | null) ?? {
        id: data.user.id,
        role: "buyer",
        full_name: null,
        phone: null,
        avatar_url: null,
        hide_on_leaderboard: false,
        is_locked: false,
      },
    };
  } catch {
    return null;
  }
}

/** Yêu cầu đăng nhập (và vai trò) trong Server Component; ngược lại chuyển hướng. */
export async function requireSession(roles?: Role[], next?: string): Promise<Session> {
  const s = await getSession();
  if (!s) redirect(`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  if (s.profile.is_locked) redirect("/auth/locked");
  if (roles && !roles.includes(s.profile.role)) redirect("/dashboard");
  return s;
}
