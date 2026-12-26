import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth";
import { i18n } from "@/lib/i18n/server";
import { DataTable, StateBadge } from "@/components/ui/data";
import { EmptyState } from "@/components/ui/form";
import { DynamicMap } from "@/components/map/dynamic-map";
import { LogisticsEstimatorCard, NewHubForm } from "./logistics-client";

export async function generateMetadata() {
  const { t } = await i18n();
  return { title: t("Hạ tầng thu gom & Logistics") };
}

export default async function LogisticsPage() {
  const [{ t }, session, supabase] = await Promise.all([i18n(), getSession(), createClient()]);

  const [{ data: hubs }, { data: listings }] = await Promise.all([
    supabase
      .from("collection_hubs")
      .select("id, name, region, area_lat, area_lng, capacity_tons, verified")
      .order("verified", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(100),
    supabase.from("listings").select("region, stock").eq("status", "active").limit(500),
  ]);

  // Compute real regional supply density from active DB listings only
  const densityMap = new Map<string, { count: number; totalStock: number }>();
  for (const l of listings ?? []) {
    const key = String(l.region || "").trim() || t("Chưa rõ khu vực");
    const cur = densityMap.get(key) ?? { count: 0, totalStock: 0 };
    cur.count += 1;
    cur.totalStock += Number(l.stock ?? 0);
    densityMap.set(key, cur);
  }
  const densityRows = [...densityMap.entries()].sort((a, b) => b[1].count - a[1].count);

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
        <Link href="/browse?view=map" className="ac-btn quiet">
          {t("Xem bản đồ chợ")}
        </Link>
      </div>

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

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">{t("Điểm tập kết & Trạm thu gom")}</h2>
        {(hubs ?? []).length === 0 ? (
          <EmptyState title={t("Chưa có điểm tập kết nào")} />
        ) : (
          <DataTable caption={t("Điểm tập kết")} head={[t("Tên điểm tập kết"), t("Khu vực"), t("Sức chứa (tấn)"), t("Trạng thái")]}>
            {(hubs ?? []).map((h) => (
              <tr key={String(h.id)}>
                <td><strong>{String(h.name)}</strong></td>
                <td>{String(h.region)}</td>
                <td>{h.capacity_tons ? String(h.capacity_tons) : "—"}</td>
                <td>
                  <StateBadge tone={h.verified ? "success" : "neutral"}>
                    {t(h.verified ? "Đã xác minh" : "Chưa xác minh")}
                  </StateBadge>
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">{t("Mật độ nguồn cung theo khu vực")}</h2>
        {densityRows.length === 0 ? (
          <EmptyState title={t("Chưa có sản phẩm nào.")} />
        ) : (
          <DataTable caption={t("Mật độ nguồn cung")} head={[t("Khu vực"), t("Số tin đăng"), t("Tổng tồn kho (đơn vị)")]}>
            {densityRows.map(([reg, stat]) => (
              <tr key={reg}>
                <td><strong>{reg}</strong></td>
                <td>{stat.count}</td>
                <td>{stat.totalStock}</td>
              </tr>
            ))}
          </DataTable>
        )}
      </section>
    </div>
  );
}
