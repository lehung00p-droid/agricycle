import { type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { apiV1Error, apiV1Ok, guardPublicApi } from "@/modules/openapi/envelope";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ batchCode: string }> }
) {
  const blocked = await guardPublicApi(request.headers, "passport");
  if (blocked) return blocked;

  const { batchCode } = await params;
  if (!/^AGC-[0-9]{8}-[A-Z0-9]{6}$/i.test(batchCode)) {
    return apiV1Error(404, "NOT_FOUND", "Invalid or unknown batch code.");
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_material_passport", { p_batch_code: batchCode.toUpperCase() });
  if (error) return apiV1Error(500, "DB_ERROR", "Unable to load passport.");
  if (!data) return apiV1Error(404, "NOT_FOUND", "Material passport not found.");

  return apiV1Ok(data, { tier: "public" });
}
