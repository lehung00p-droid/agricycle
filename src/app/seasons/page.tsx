import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getCategories } from "@/lib/queries";
import { getSession } from "@/lib/auth";
import { i18n } from "@/lib/i18n/server";
import { Alert } from "@/components/ui/form";
import type { SeasonalForecastRow, SeasonalListingRow } from "@/modules/seasons/catalog";
import { SeasonsClient } from "./seasons-client";

export async function generateMetadata() {
  const { t } = await i18n();
  return { title: t("Bản đồ mùa vụ & Nguồn cung") };
}

export default async function SeasonsPage() {
  const [{ t }, categories, session, supabase] = await Promise.all([
    i18n(),
    getCategories(),
    getSession(),
    createClient(),
  ]);

  const [{ data: listingData, error: listingErr }, { data: forecastData, error: forecastErr }] =
    await Promise.all([
      supabase
        .from("listings")
        .select("id, title, region, category_id, stock, unit, harvest_window, area_lat, area_lng, categories(name, weight_per_unit_kg), organizations(verification_status)")
        .eq("status", "active")
        .gt("stock", 0)
        .limit(300),
      supabase
        .from("seasonal_supply_forecasts")
        .select("id, title, region, category_id, area_lat, area_lng, harvest_month_start, harvest_month_end, season_label, projected_kg, data_status, notes, categories(name)")
        .order("harvest_month_start")
        .limit(200),
    ]);

  const listings: SeasonalListingRow[] = (listingData ?? []).map((row) => {
    const cat = row.categories as unknown as { name?: string; weight_per_unit_kg?: Record<string, number> } | null;
    const org = row.organizations as unknown as { verification_status?: string } | null;
    return {
      id: String(row.id),
      title: String(row.title),
      region: (row.region as string | null) ?? null,
      categoryId: (row.category_id as string | null) ?? null,
      categoryName: cat?.name ?? null,
      stock: Number(row.stock),
      unit: String(row.unit),
      weightPerUnitKg: cat?.weight_per_unit_kg ?? null,
      harvestWindow: (row.harvest_window as string | null) ?? null,
      verifiedOrg: org?.verification_status === "verified",
      areaLat: row.area_lat != null ? Number(row.area_lat) : null,
      areaLng: row.area_lng != null ? Number(row.area_lng) : null,
    };
  });

  const forecasts: SeasonalForecastRow[] = (forecastData ?? []).map((row) => {
    const cat = row.categories as unknown as { name?: string } | null;
    return {
      id: String(row.id),
      title: String(row.title),
      region: String(row.region),
      categoryId: (row.category_id as string | null) ?? null,
      categoryName: cat?.name ?? null,
      areaLat: row.area_lat != null ? Number(row.area_lat) : null,
      areaLng: row.area_lng != null ? Number(row.area_lng) : null,
      harvestMonthStart: Number(row.harvest_month_start),
      harvestMonthEnd: Number(row.harvest_month_end),
      seasonLabel: (row.season_label as string | null) ?? null,
      projectedKg: Number(row.projected_kg),
      dataStatus: row.data_status as SeasonalForecastRow["dataStatus"],
      notes: (row.notes as string | null) ?? null,
    };
  });

  const canCreate = Boolean(session && (session.profile.role === "farmer" || session.profile.role === "admin"));
  const forecastTableMissing = Boolean(forecastErr);

  return (
    <div className="space-y-6">
      <div className="split-row">
        <div>
          <p className="eyebrow">{t("Chuỗi cung ứng & Mùa vụ")}</p>
          <h1>{t("Bản đồ mùa vụ & Nguồn cung")}</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            {t("Theo dõi nguồn phụ phẩm theo tháng thu hoạch trên 34 tỉnh/thành, phân biệt rõ dữ liệu tự khai báo, dự kiến mùa vụ và đã xác nhận.")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/sourcing" className="ac-btn quiet">
            {t("Ghép cung cầu & Gom hàng")}
          </Link>
          <Link href="/logistics" className="ac-btn quiet">
            {t("Bản đồ & Logistics")}
          </Link>
        </div>
      </div>

      {listingErr && <Alert kind="error">{t("Không tải được dữ liệu nguồn cung hiện có.")}</Alert>}
      {forecastTableMissing && (
        <Alert kind="info">{t("Bảng dự báo mùa vụ sẽ sẵn sàng sau khi áp migration Phase 3 lên cơ sở dữ liệu.")}</Alert>
      )}

      <SeasonsClient
        listings={listings}
        forecasts={forecastTableMissing ? [] : forecasts}
        categories={categories.map((c) => ({ id: c.id, name: c.name }))}
        canCreateForecast={canCreate}
      />
    </div>
  );
}
