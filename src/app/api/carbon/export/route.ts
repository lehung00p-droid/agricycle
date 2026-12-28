import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  buildEsgCsvReport,
  buildEsgExcelXmlReport,
  buildEsgJsonReport,
  type CarbonAnalyticsPayload,
} from "@/modules/carbon/report";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) {
    return NextResponse.json({ ok: false, error: "AUTH_REQUIRED" }, { status: 401 });
  }

  const rl = await checkRateLimit(`carbon-export:${auth.user.id}`, 10, 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { ok: false, error: "RATE_LIMITED" },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const sp = request.nextUrl.searchParams;
  const rawFormat = sp.get("format");
  const format = rawFormat === "json" ? "json" : rawFormat === "xls" ? "xls" : "csv";
  const scopeRaw = sp.get("scope");
  const scope = scopeRaw === "organization" ? "organization" : scopeRaw === "platform" ? "platform" : "me";
  const orgId = sp.get("orgId");
  const months = Math.min(Math.max(Number(sp.get("months")) || 12, 1), 36);

  if (scope === "organization" && (!orgId || !/^[0-9a-f-]{36}$/i.test(orgId))) {
    return NextResponse.json({ ok: false, error: "INVALID_ORG_ID" }, { status: 400 });
  }

  const { data, error } = await supabase.rpc("get_carbon_analytics", {
    p_scope: scope,
    p_org_id: scope === "organization" ? orgId : null,
    p_months: months,
  });
  if (error || !data) {
    const status = /FORBIDDEN/i.test(error?.message ?? "") ? 403 : 500;
    return NextResponse.json({ ok: false, error: "EXPORT_FAILED" }, { status });
  }

  const analytics = data as CarbonAnalyticsPayload;
  if (analytics.methodology?.version_code) {
    await supabase.rpc("record_esg_export", {
      p_org_id: scope === "organization" ? orgId : null,
      p_period_start: analytics.period_start,
      p_period_end: analytics.period_end,
      p_format: format,
      p_mass_kg: Number(analytics.summary.recovered_mass_kg),
      p_co2e_kg: Number(analytics.summary.total_co2e_kg),
      p_version: analytics.methodology.version_code,
    });
  }

  const filename = `agricycle-esg-${scope}-${analytics.period_end}.${format}`;
  if (format === "json") {
    return new NextResponse(JSON.stringify(buildEsgJsonReport(analytics), null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  }

  if (format === "xls") {
    return new NextResponse(buildEsgExcelXmlReport(analytics), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.ms-excel; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  }

  return new NextResponse(buildEsgCsvReport(analytics), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
