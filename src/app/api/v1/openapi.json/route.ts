import { NextResponse } from "next/server";
import { getSiteUrl } from "@/lib/env";
import { buildOpenApiSpec, OPENAPI_CORS_HEADERS } from "@/modules/openapi/envelope";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(buildOpenApiSpec(getSiteUrl()), {
    status: 200,
    headers: OPENAPI_CORS_HEADERS,
  });
}
