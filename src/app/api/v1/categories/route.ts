import { type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { apiV1Error, apiV1Ok, guardPublicApi } from "@/modules/openapi/envelope";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const blocked = await guardPublicApi(request.headers, "categories");
  if (blocked) return blocked;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("categories")
    .select("id, slug, name, description, co2e_factor_kg_per_kg, weight_per_unit_kg")
    .eq("is_active", true)
    .order("sort_order");
  if (error) return apiV1Error(500, "DB_ERROR", "Unable to load categories.");

  return apiV1Ok(data ?? [], {
    count: (data ?? []).length,
    factors_verified_standard: false,
  });
}
