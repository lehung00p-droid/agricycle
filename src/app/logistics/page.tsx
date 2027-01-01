import Link from "next/link";
import { MapPin, PackageCheck, Warehouse } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth";
import { i18n } from "@/lib/i18n/server";
import { aggregateRegionalSupply, type SupplyListingInput } from "@/lib/inventory";
import { DataTable, StateBadge } from "@/components/ui/data";
import { Alert, EmptyState } from "@/components/ui/form";
import { DynamicMap } from "@/components/map/dynamic-map";
import { LogisticsEstimatorCard, NewHubForm } from "./logistics-client";
import { DispatchPanel } from "./dispatch-panel";

export async function generateMetadata() {
  const { t } = await i18n();
  return { title: t("Hạ tầng thu gom & Logistics") };
}

export default async function LogisticsPage() {
  const [{ t, formatKg }, session, supabase] = await Promise.all([i18n(), getSession(), createClient()]);

  const [{ data: hubs, error: hubsError }, { data: listings, error: listingsError }] = await Promise.all([
    supabase
      .from("collection_hubs")
      .select("id, name, hub_code, region, area_lat, area_lng, capacity_tons, capacity_kg, current_stock_kg, operating_hours, hub_status, verified")
      .order("verified", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("listings")
      .select("id, region, province_code, region_resolution_status, stock, unit, unit_weight_kg_override, categories(weight_per_unit_kg)")
      .eq("status", "active")
      .limit(500),
  ]);
  const loadError = Boolean(hubsError || listingsError);

  const [carriersRes, tripsRes] = session
    ? await Promise.all([
        supabase.from("carriers").select("id, name").eq("active", true).order("created_at", { ascending: false }).limit(50),
        supabase.from("logistics_trips").select("id, trip_code, status").order("created_at", { ascending: false }).limit(50),
      ])
    : [{ data: [] }, { data: [] }];

  const supply = aggregateRegionalSupply((listings ?? []) as unknown as SupplyListingInput[]);

  const hubPoints = (hubs ?? []).map((h) => ({
    id: String(h.id),
    lat: Number(h.area_lat),
    lng: Number(h.area_lng),
    kind: "hub" as const,
    title: String(h.name),
    subtitle: `${h.region}${h.capacity_tons ? ` · ${h.capacity_tons} t` : ""}`,
  }));

  const canAddHub = session && (session.profile.role === "farmer" || session.profile.role === "admin");

  return (
    <div className="space-y-6">
      <div className="split-row">
        <div>
          <p className="eyebrow">{t("Chuỗi cung ứng & Địa không gian")}</p>
          <h1>{t("Hạ tầng thu gom & Logistics")}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/sourcing" className="ac-btn quiet">
            {t("Ghép cung cầu & Gom hàng")}
          </Link>
          <Link href="/seasons" className="ac-btn quiet">
            {t("Bản đồ mùa vụ")}
          </Link>
          <Link href="/browse?view=map" className="ac-btn quiet">
            {t("Xem bản đồ chợ")}
          </Link>
        </div>
      </div>

      {loadError ? (
        <Alert kind="error">{t("Không tải được dữ liệu hậu cần. Vui lòng thử lại sau.")}</Alert>
      ) : (
        <div className="queue-metrics">
          <div className="surface">
            <Warehouse aria-hidden />
            <div>
              <strong>{(hubs ?? []).length}</strong>
              <span>{t("Điểm tập kết")}</span>
            </div>
          </div>
          <div className="surface">
            <MapPin aria-hidden />
            <div>
              <strong>{supply.rows.length}</strong>
              <span>{t("Khu vực có nguồn cung")}</span>
            </div>
          </div>
          <div className="surface">
            <PackageCheck aria-hidden />
            <div>
              <strong>{formatKg(supply.totalConvertibleKg, 0)} kg</strong>
              <span>{t("Khối lượng quy đổi ước tính")}</span>
            </div>
          </div>
        </div>
      )}

      <LogisticsEstimatorCard />

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">{t("Bản đồ điểm tập kết phụ phẩm")}</h2>
        <div className="map-frame">
          <DynamicMap points={hubPoints} overview label={t("Bản đồ điểm tập kết phụ phẩm")} />
        </div>
        <p className="map-caption">
          {t("Tọa độ điểm tập kết được làm tròn khu vực. Không dùng tọa độ ước lượng để tính cước thực tế.")}
        </p>
      </section>

      {canAddHub && <NewHubForm />}

      {session && (
        <DispatchPanel
          hubs={(hubs ?? []).map((h) => ({
            id: String(h.id),
            name: String(h.name),
            capacityKg: h.capacity_kg ? Number(h.capacity_kg) : null,
            currentStockKg: Number(h.current_stock_kg ?? 0),
          }))}
          carriers={(carriersRes.data ?? []).map((c) => ({ id: String(c.id), name: String(c.name) }))}
          trips={(tripsRes.data ?? []).map((tr) => ({ id: String(tr.id), tripCode: String(tr.trip_code), status: String(tr.status) }))}
        />
      )}

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">{t("Điểm tập kết & Trạm thu gom")}</h2>
        {(hubs ?? []).length === 0 ? (
          <EmptyState title={t("Chưa có điểm tập kết nào")} />
        ) : (
          <DataTable
            caption={t("Điểm tập kết")}
            head={[t("Tên điểm tập kết"), t("Khu vực"), t("Tồn / Sức chứa (kg)"), t("Loại điểm"), t("Trạng thái")]}
          >
            {(hubs ?? []).map((h) => {
              const capKg = h.capacity_kg ? Number(h.capacity_kg) : h.capacity_tons ? Number(h.capacity_tons) * 1000 : null;
              const stockKg = Number(h.current_stock_kg ?? 0);
              const hubStatus = String(h.hub_status ?? "planned");
              return (
                <tr key={String(h.id)}>
                  <td>
                    <strong>{String(h.name)}</strong>
                    {h.hub_code ? <span className="ml-1.5 text-xs text-muted-foreground">({String(h.hub_code)})</span> : null}
                  </td>
                  <td>{String(h.region)}</td>
                  <td className="tabular-nums">
                    {formatKg(stockKg, 0)} / {capKg ? formatKg(capKg, 0) : "—"} kg
                  </td>
                  <td>
                    <StateBadge tone={hubStatus === "active" ? "success" : hubStatus === "demo" ? "warning" : "neutral"}>
                      {hubStatus}
                    </StateBadge>
                  </td>
                  <td>
                    <StateBadge tone={h.verified ? "success" : "neutral"}>
                      {t(h.verified ? "Đã xác minh" : "Chưa xác minh")}
                    </StateBadge>
                  </td>
                </tr>
              );
            })}
          </DataTable>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">{t("Mật độ nguồn cung theo khu vực")}</h2>
        <p className="text-sm text-muted-foreground">
          {t("Tồn kho được tách theo từng đơn vị gốc (không cộng lẫn kg, bó, bao) và quy đổi kg/tấn theo hệ số danh mục.")}
        </p>
        {(supply.ambiguousRegionListings > 0 || supply.totalUnconvertibleListings > 0) && (
          <Alert kind="info">
            {supply.ambiguousRegionListings > 0 && (
              <span>
                {t("Có")} {supply.ambiguousRegionListings} {t("tin đăng ghi vùng mơ hồ (chưa xác định tỉnh/thành cụ thể), được tách riêng.")}{" "}
              </span>
            )}
            {supply.totalUnconvertibleListings > 0 && (
              <span>
                {t("Có")} {supply.totalUnconvertibleListings} {t("tin chưa có hệ số quy đổi sang kg, chỉ hiển thị đơn vị gốc.")}
              </span>
            )}
          </Alert>
        )}
        {supply.rows.length === 0 ? (
          <EmptyState title={t("Chưa có sản phẩm nào.")} />
        ) : (
          <DataTable
            caption={t("Mật độ nguồn cung")}
            head={[t("Khu vực (34 tỉnh/thành)"), t("Số tin đăng"), t("Khối lượng quy đổi (kg / tấn)"), t("Tồn theo đơn vị gốc"), t("Trạng thái")]}
          >
            {supply.rows.map((row) => (
              <tr key={row.key}>
                <td>
                  <strong>{row.label}</strong>
                  {row.resolutionStatus === "mapped_from_former" && (
                    <span className="ml-1.5 text-xs text-muted-foreground">({t("ánh xạ từ tỉnh cũ")})</span>
                  )}
                </td>
                <td className="tabular-nums">{row.listingCount}</td>
                <td className="tabular-nums">
                  {row.convertibleKg > 0 ? `${formatKg(row.convertibleKg, 0)} kg (${row.convertibleTons} t)` : "—"}
                </td>
                <td className="text-sm">
                  {Object.entries(row.byUnit)
                    .map(([unit, qty]) => `${formatKg(qty, 0)} ${unit}`)
                    .join(" · ")}
                </td>
                <td>
                  {row.resolutionStatus === "ambiguous" ? (
                    <StateBadge tone="warning">{t("Vùng mơ hồ")}</StateBadge>
                  ) : row.resolutionStatus === "unmapped" ? (
                    <StateBadge tone="neutral">{t("Chưa ánh xạ")}</StateBadge>
                  ) : row.unconvertibleCount > 0 ? (
                    <StateBadge tone="warning">{t("Thiếu hệ số kg")}</StateBadge>
                  ) : (
                    <StateBadge tone="success">{t("Đã chuẩn hóa")}</StateBadge>
                  )}
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </section>
    </div>
  );
}
