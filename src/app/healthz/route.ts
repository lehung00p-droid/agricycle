import { logger } from "@/lib/logger";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";

export const dynamic = "force-dynamic";

function resolveRequestId(req?: Request): string {
  const incoming = req?.headers.get("x-request-id")?.trim();
  if (incoming && /^[A-Za-z0-9._-]{8,64}$/.test(incoming)) return incoming;
  return crypto.randomUUID();
}

/** Kiểm tra sống + kết nối DB. Kèm x-request-id, không lộ chi tiết lỗi hay secret. */
export async function GET(req: Request) {
  const requestId = resolveRequestId(req);
  const headers = {
    "x-request-id": requestId,
    "Cache-Control": "no-store",
  };
  if (!isSupabaseConfigured()) {
    logger.error("healthz.not_configured");
    return NextResponse.json({ ok: false, db: "not_configured" }, { status: 503, headers });
  }
  try {
    const { error } = await (await createClient()).from("categories").select("id", { head: true, count: "exact" }).limit(1);
    if (error) throw error;
    return NextResponse.json({ ok: true, db: "up" }, { status: 200, headers });
  } catch (error) {
    logger.error("healthz.categories", error);
    return NextResponse.json({ ok: false, db: "error" }, { status: 503, headers });
  }
}
