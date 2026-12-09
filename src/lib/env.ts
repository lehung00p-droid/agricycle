/** Đọc biến môi trường công khai với giá trị dự phòng để build không cần Supabase thật. */
export function getSupabaseUrl(): string {
  return (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim() || "https://placeholder.supabase.co";
}

export function getSupabaseKey(): string {
  return (
    (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "").trim() ||
    (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "").trim() ||
    "placeholder-key"
  );
}

export function isSupabaseConfigured(): boolean {
  return Boolean((process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim());
}

export function getSiteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").trim().replace(/\/$/, "");
}

export function isGoogleAuthEnabled(): boolean {
  return process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED === "true";
}
