import { logger } from "@/lib/logger";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";

export const dynamic = "force-dynamic";

/** Kiểm tra sống + kết nối DB. Không lộ chi tiết lỗi. */
export async function GET() {
  if (!isSupabaseConfigured()) {
    logger.error("healthz.not_configured");
    return NextResponse.json({ ok: false, db: "not_configured" }, { status: 503 });
  }
  try {
    const { error } = await (await createClient()).from("categories").select("id", { head: true, count: "exact" }).limit(1);
    if (error) throw error;
    return NextResponse.json({ ok: true, db: "up" });
  } catch (error) {
    logger.error("healthz.categories",error);
    return NextResponse.json({ ok: false, db: "error" }, { status: 503 });
  }
}
