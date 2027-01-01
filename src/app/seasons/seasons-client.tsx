"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, MapPin, PackageCheck } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { useToast } from "@/components/ui/toast";
import { DynamicMap } from "@/components/map/dynamic-map";
import { DataTable, StateBadge } from "@/components/ui/data";
import { Alert, EmptyState, Select } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { VietnamPlacePicker, type PlaceValue } from "@/components/domain/vietnam-place-picker";
import { VIETNAM_PROVINCES } from "@/lib/vietnam-places";
import { createSeasonalForecastAction } from "@/modules/seasons/actions";
import {
  summarizeSeasonalSupply,
  type SeasonalForecastRow,
  type SeasonalListingRow,
  type SeasonDataStatus,
} from "@/modules/seasons/catalog";

const EMPTY_PLACE: PlaceValue = { label: "", province: "", lat: null, lng: null };

export function SeasonsClient({
  listings,
  forecasts,
  categories,
  canCreateForecast,
}: {
  listings: SeasonalListingRow[];
  forecasts: SeasonalForecastRow[];
  categories: { id: string; name: string }[];
  canCreateForecast: boolean;
}) {
  const { t, formatKg } = useI18n();
  const toast = useToast();
  const router = useRouter();
  const [month, setMonth] = useState<string>("");
  const [categoryId, setCategoryId] = useState("");
  const [region, setRegion] = useState("");
  const [statusFilter, setStatusFilter] = useState<SeasonDataStatus | "">("");

  // Forecast form state
  const [fTitle, setFTitle] = useState("");
  const [fCat, setFCat] = useState("");
  const [fMonthStart, setFMonthStart] = useState("2");
  const [fMonthEnd, setFMonthEnd] = useState("4");
  const [fSeasonLabel, setFSeasonLabel] = useState("Vụ Đông Xuân");
  const [fKg, setFKg] = useState("5000");
  const [fPlace, setFPlace] = useState<PlaceValue>(EMPTY_PLACE);
  const [fError, setFError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const summary = useMemo(
    () =>
      summarizeSeasonalSupply(listings, forecasts, {
        month: month ? Number(month) : null,
        categoryId: categoryId || null,
        region: region || null,
        status: statusFilter,
      }),
    [listings, forecasts, month, categoryId, region, statusFilter]
  );

  const mapPoints = useMemo(() => {
    const pts = [];
    for (const l of summary.filteredListings) {
      if (l.areaLat !== null && l.areaLng !== null) {
        pts.push({
          id: `l-${l.id}`,
          kind: "seller" as const,
          lat: l.areaLat,
          lng: l.areaLng,
          title: l.title,
          subtitle: `${formatKg(l.massKg, 0)} kg · ${l.dataStatus === "confirmed" ? t("Đã xác nhận") : t("Tự khai báo")}`,
          href: `/browse/${l.id}`,
        });
      }
    }
    for (const f of summary.filteredForecasts) {
      if (f.areaLat !== null && f.areaLng !== null) {
        pts.push({
          id: `f-${f.id}`,
          kind: "hub" as const,
          lat: f.areaLat,
          lng: f.areaLng,
          title: f.title,
          subtitle: `${formatKg(f.projectedKg, 0)} kg · ${t("Dự kiến mùa vụ")} (T${f.harvestMonthStart}–T${f.harvestMonthEnd})`,
        });
      }
    }
    return pts;
  }, [summary, formatKg, t]);

  const statusBadge = (s: SeasonDataStatus) => {
    if (s === "confirmed") return <StateBadge tone="success">{t("Đã xác nhận")}</StateBadge>;
    if (s === "projected") return <StateBadge tone="warning">{t("Dự kiến mùa vụ")}</StateBadge>;
    return <StateBadge tone="neutral">{t("Tự khai báo")}</StateBadge>;
  };

  function submitForecast(e: React.FormEvent) {
    e.preventDefault();
    setFError(null);
    start(async () => {
      const res = await createSeasonalForecastAction({
        title: fTitle,
        categoryId: fCat,
        region: fPlace.label || fPlace.province,
        lat: fPlace.lat,
        lng: fPlace.lng,
        harvestMonthStart: Number(fMonthStart),
        harvestMonthEnd: Number(fMonthEnd),
        seasonLabel: fSeasonLabel,
        projectedKg: Number(fKg),
        dataStatus: "projected",
      });
      if (!res.ok) {
        setFError(res.error);
        return;
      }
      toast(t("Đã khai báo sản lượng mùa vụ dự kiến."));
      setFTitle("");
      setFPlace(EMPTY_PLACE);
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div className="queue-metrics">
        <div className="surface">
          <PackageCheck aria-hidden />
          <div>
            <strong className="tabular-nums">{formatKg(summary.totalCurrentKg, 0)} kg</strong>
            <span>{t("Khối lượng hiện có (tin đang bán)")}</span>
          </div>
        </div>
        <div className="surface">
          <CalendarDays aria-hidden />
          <div>
            <strong className="tabular-nums">{formatKg(summary.totalProjectedKg, 0)} kg</strong>
            <span>{t("Khối lượng dự kiến mùa vụ")}</span>
          </div>
        </div>
        <div className="surface">
          <MapPin aria-hidden />
          <div>
            <strong className="tabular-nums">{summary.regions.length}</strong>
            <span>{t("Khu vực có dữ liệu")}</span>
          </div>
        </div>
      </div>

      <div className="filter-stack">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Select value={month} onChange={(e) => setMonth(e.target.value)} aria-label={t("Tháng thu hoạch")}>
            <option value="">{t("Mọi tháng trong năm")}</option>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={String(m)}>
                {t("Tháng")} {m}
              </option>
            ))}
          </Select>
          <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} aria-label={t("Danh mục")}>
            <option value="">{t("Mọi danh mục")}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>
          <Select value={region} onChange={(e) => setRegion(e.target.value)} aria-label={t("Tỉnh / Thành phố")}>
            <option value="">{t("Tất cả 34 tỉnh/thành")}</option>
            {VIETNAM_PROVINCES.map((p) => (
              <option key={p.code} value={p.name}>{p.name}</option>
            ))}
          </Select>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as SeasonDataStatus | "")} aria-label={t("Trạng thái dữ liệu")}>
            <option value="">{t("Mọi trạng thái dữ liệu")}</option>
            <option value="declared">{t("Tự khai báo")}</option>
            <option value="projected">{t("Dự kiến mùa vụ")}</option>
            <option value="confirmed">{t("Đã xác nhận")}</option>
          </Select>
        </div>
      </div>

      <section className="space-y-3">
        <div className="map-frame">
          <DynamicMap overview points={mapPoints} label={t("Bản đồ nguồn cung theo mùa vụ")} />
        </div>
        <p className="map-caption">
          {t("Bản đồ chỉ hiển thị khu vực đã làm tròn 0,1° từ tin đăng thật và khai báo mùa vụ. Ghim xanh: hàng hiện có · Ghim nâu: dự kiến mùa vụ.")}
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">{t("Tổng hợp theo khu vực")}</h2>
        {summary.regions.length === 0 ? (
          <EmptyState title={t("Chưa có dữ liệu nguồn cung cho bộ lọc này")} />
        ) : (
          <DataTable
            caption={t("Nguồn cung theo khu vực và mùa vụ")}
            head={[
              t("Khu vực"),
              t("Hiện có (kg)"),
              t("Dự kiến mùa vụ (kg)"),
              t("Số tin / Dự báo"),
              t("Phân loại dữ liệu"),
            ]}
          >
            {summary.regions.map((r) => (
              <tr key={r.region}>
                <td><strong>{r.region}</strong></td>
                <td className="font-semibold text-primary tabular-nums">{formatKg(r.currentAvailableKg, 0)}</td>
                <td className="tabular-nums">{formatKg(r.projectedKg, 0)}</td>
                <td className="tabular-nums">{r.listingCount} / {r.forecastCount}</td>
                <td>
                  <div className="flex flex-wrap gap-1">
                    {r.statuses.map((s) => (
                      <span key={s}>{statusBadge(s)}</span>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </section>

      {canCreateForecast && (
        <details className="surface">
          <summary className="cursor-pointer font-semibold">{t("Khai báo sản lượng mùa vụ dự kiến")}</summary>
          <form onSubmit={submitForecast} className="mt-4 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="fc-title">{t("Tên vụ / phụ phẩm dự kiến")}</Label>
                <Input id="fc-title" value={fTitle} onChange={(e) => setFTitle(e.target.value)} required minLength={3} placeholder={t("VD: Vỏ xoài & cành tỉa vụ xoài Cam Lâm 2027")} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="fc-cat">{t("Danh mục")}</Label>
                <Select id="fc-cat" value={fCat} onChange={(e) => setFCat(e.target.value)}>
                  <option value="">{t("— Chọn danh mục —")}</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="fc-ms">{t("Từ tháng")}</Label>
                <Input id="fc-ms" type="number" min={1} max={12} value={fMonthStart} onChange={(e) => setFMonthStart(e.target.value)} required />
              </div>
              <div className="space-y-1">
                <Label htmlFor="fc-me">{t("Đến tháng")}</Label>
                <Input id="fc-me" type="number" min={1} max={12} value={fMonthEnd} onChange={(e) => setFMonthEnd(e.target.value)} required />
              </div>
              <div className="space-y-1">
                <Label htmlFor="fc-season">{t("Tên mùa vụ")}</Label>
                <Input id="fc-season" value={fSeasonLabel} onChange={(e) => setFSeasonLabel(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="fc-kg">{t("Sản lượng dự kiến (kg)")}</Label>
                <Input id="fc-kg" type="number" min={1} value={fKg} onChange={(e) => setFKg(e.target.value)} required />
              </div>
            </div>
            <VietnamPlacePicker idPrefix="fc-place" label={t("Khu vực mùa vụ (tự làm tròn 0,1°)")} value={fPlace} onChange={setFPlace} />
            {fError && <Alert kind="error">{fError}</Alert>}
            <Button type="submit" disabled={pending}>
              {pending ? t("Đang lưu...") : t("Lưu dự báo mùa vụ")}
            </Button>
          </form>
        </details>
      )}
    </div>
  );
}
