import { type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { apiV1Error, apiV1Ok, guardPublicApi } from "@/modules/openapi/envelope";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const blocked = await guardPublicApi(request.headers, "impact");
  if (blocked) return blocked;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_platform_impact");
  if (error) return apiV1Error(500, "DB_ERROR", "Unable to load platform impact.");

  const row = Array.isArray(data) ? data[0] : data;
  return apiV1Ok(
    {
      total_co2e_kg: Number(row?.total_co2e_kg ?? 0),
      completed_items: Number(row?.completed_items ?? 0),
      farmers: Number(row?.farmers ?? 0),
      buyers: Number(row?.buyers ?? 0),
    },
    {
      verified_carbon_credit: false,
      note: "Internal reference estimate computed on seller-side ledger entries only.",
    }
  );
}
