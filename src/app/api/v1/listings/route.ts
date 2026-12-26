import { type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { apiV1Error, apiV1Ok, guardPublicApi } from "@/modules/openapi/envelope";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const blocked = await guardPublicApi(request.headers, "listings");
  if (blocked) return blocked;

  const sp = request.nextUrl.searchParams;
  const limit = Math.min(Math.max(Math.floor(Number(sp.get("limit")) || 20), 1), 50);
  const region = (sp.get("region") || "").trim().slice(0, 60);

  const supabase = await createClient();
  // Explicitly select public columns ONLY — never expose lat, lng, or pickup_locations.
  let q = supabase
    .from("listings")
    .select("id, title, price, unit, stock, region, min_order_qty, moisture_pct, packaging_type, harvest_window, area_lat, area_lng, location_precision, created_at, categories(slug, name)")
    .eq("status", "active")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (region) q = q.ilike("region", `%${region}%`);

  const { data, error } = await q;
  if (error) return apiV1Error(500, "DB_ERROR", "Unable to load listings.");

  return apiV1Ok(data ?? [], {
    count: (data ?? []).length,
    limit,
    coordinates_note: "Only rounded regional area coordinates are exposed when seller consented.",
  });
}
