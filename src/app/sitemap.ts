import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = getSiteUrl();
  const statics = ["", "/browse", "/leaderboard", "/phuong-phap-tinh", "/terms", "/privacy"].map((p) => ({ url: `${base}${p}`, changeFrequency: "daily" as const }));
  try {
    const { data } = await (await createClient()).from("listings").select("id, created_at").eq("status", "active").order("created_at", { ascending: false }).limit(1000);
    return [...statics, ...(data ?? []).map((l) => ({ url: `${base}/browse/${l.id}`, lastModified: l.created_at as string }))];
  } catch {
    return statics;
  }
}
