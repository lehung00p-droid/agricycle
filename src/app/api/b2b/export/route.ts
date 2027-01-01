import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { escapeCsvCell } from "@/modules/organizations/csv";

const UUID_RE = /^[0-9a-f-]{36}$/i;

export async function GET(req: NextRequest) {
  const orgId = req.nextUrl.searchParams.get("org") ?? "";
  if (!UUID_RE.test(orgId)) {
    return NextResponse.json({ error: "INVALID_ORG_ID" }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) {
    return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401 });
  }

  const { data: member } = await supabase
    .from("organization_members")
    .select("role")
    .eq("org_id", orgId)
    .eq("user_id", auth.user.id)
    .eq("status", "active")
    .maybeSingle();

  const { data: me } = await supabase.from("users").select("role").eq("id", auth.user.id).maybeSingle();
  if (!member && me?.role !== "admin") {
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  }

  const [{ data: listings }, { data: plans }, { data: contracts }] = await Promise.all([
    supabase
      .from("listings")
      .select("id, title, price, unit, stock, status, quality_grade, moisture_pct, impurity_pct")
      .eq("organization_id", orgId)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("procurement_plans")
      .select("id, title, period_type, period_start, period_end, target_kg, budget_limit_vnd, status")
      .eq("org_id", orgId)
      .order("period_start", { ascending: false })
      .limit(200),
    supabase
      .from("supply_contracts")
      .select("id, title, version, total_quantity_kg, agreed_unit_price_vnd, total_value_vnd, status")
      .eq("buyer_org_id", orgId)
      .order("created_at", { ascending: false })
      .limit(200),
  ]);

  const lines: string[] = ["record_type,id,title,metric_a,metric_b,metric_c,status"];
  for (const l of listings ?? []) {
    lines.push(["listing", l.id, l.title, `${l.price}/${l.unit}`, `stock=${l.stock}`, `grade=${l.quality_grade ?? "unknown"}`, l.status].map(escapeCsvCell).join(","));
  }
  for (const p of plans ?? []) {
    lines.push(["plan", p.id, p.title, `${p.period_start}..${p.period_end}`, `target_kg=${p.target_kg}`, `budget_vnd=${p.budget_limit_vnd}`, p.status].map(escapeCsvCell).join(","));
  }
  for (const c of contracts ?? []) {
    lines.push(["contract", c.id, c.title, `v${c.version}`, `qty_kg=${c.total_quantity_kg}`, `value_vnd=${c.total_value_vnd}`, c.status].map(escapeCsvCell).join(","));
  }

  return new NextResponse("\uFEFF" + lines.join("\r\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="agricycle-b2b-${orgId.slice(0, 8)}.csv"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
}
