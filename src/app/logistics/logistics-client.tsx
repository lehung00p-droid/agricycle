"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Truck, Plus, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Alert, Select } from "@/components/ui/form";
import { DataTable, StateBadge } from "@/components/ui/data";
import { useI18n } from "@/lib/i18n/client";
import { useToast } from "@/components/ui/toast";
import { VietnamPlacePicker, type PlaceValue } from "@/components/domain/vietnam-place-picker";
import {
  estimateAdvancedLogistics,
  MATERIAL_BULK_DENSITY_KG_PER_M3,
  type AdvancedLogisticsResult,
} from "@/modules/logistics/estimator";
import { createCollectionHub } from "@/modules/logistics/actions";

const EMPTY_PLACE: PlaceValue = { label: "", province: "", lat: null, lng: null };

export function LogisticsEstimatorCard() {
  const { t, locale, formatVND } = useI18n();
  const [stops, setStops] = useState<PlaceValue[]>([EMPTY_PLACE]);
  const [destination, setDestination] = useState<PlaceValue>(EMPTY_PLACE);
  const [weightKg, setWeightKg] = useState("2000");
  const [materialSlug, setMaterialSlug] = useState("rom-ra");
  const [volumeOverride, setVolumeOverride] = useState("");
  const [actualQuote, setActualQuote] = useState("");
  const [result, setResult] = useState<AdvancedLogisticsResult | null>(null);
  const [routeMeta, setRouteMeta] = useState<{
    distanceKm: number;
    distanceMethod: string;
    provider: string;
    isFallback: boolean;
    fetchedAt: string;
    warnings: string[];
  } | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);

  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    const toCoord = (p: PlaceValue) =>
      p.lat !== null && p.lng !== null && Number.isFinite(p.lat) && Number.isFinite(p.lng)
        ? { lat: p.lat, lng: p.lng, estimated: false }
        : null;
    let roadDistanceKm: number | null = null;
    setRouteMeta(null);
    const firstStop = toCoord(stops[0]);
    const destCoord = toCoord(destination);
    if (stops.length === 1 && firstStop && destCoord) {
      setRouteLoading(true);
      try {
        const res = await fetch("/api/logistics/route", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            origin: { lat: firstStop.lat, lng: firstStop.lng, precision: "exact_verified" },
            destination: { lat: destCoord.lat, lng: destCoord.lng, precision: "exact_verified" },
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.ok) {
            setRouteMeta(data);
            if (!data.isFallback && typeof data.distanceKm === "number") {
              roadDistanceKm = data.distanceKm;
            }
          }
        }
      } catch {
        // Fallback transparently to local Haversine estimator
      } finally {
        setRouteLoading(false);
      }
    }
    setResult(
      estimateAdvancedLogistics({
        stops: stops.map(toCoord),
        destination: destCoord,
        weightKg: Number(weightKg),
        materialSlug,
        volumeM3: volumeOverride.trim() === "" ? null : Number(volumeOverride),
        roadDistanceKm,
        carrierActualQuoteVnd: actualQuote.trim() === "" ? null : Number(actualQuote),
      })
    );
  };

  const reasonLabel: Record<string, string> = {
    MISSING_COORDS: t("Thiếu tọa độ thực tế ở điểm đi hoặc điểm đến."),
    ESTIMATED_COORDS_REJECTED: t("Không tính phí từ tọa độ ước lượng."),
    OUT_OF_BOUNDS: t("Tọa độ nằm ngoài phạm vi Việt Nam."),
    INVALID_WEIGHT: t("Khối lượng phải lớn hơn 0."),
    INVALID_VOLUME: t("Thể tích phải lớn hơn 0."),
  };

  const limitLabel = (factor: "weight" | "volume" | "balanced") => {
    if (factor === "volume") return t("Giới hạn theo thể tích");
    if (factor === "weight") return t("Giới hạn theo tải trọng");
    return t("Cân bằng tải & thể tích");
  };

  const materialKeys = ["rom-ra", "trau", "vo-ca-phe", "ba-ca-phe", "vo-dua", "thai-mia", "vo-trai-cay", "phan-chuong", "default"];

  return (
    <form onSubmit={run} className="surface space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Truck className="size-5 text-primary" aria-hidden />
          <h2 className="text-xl font-semibold">{t("Ước tính & so sánh phương án vận chuyển")}</h2>
        </div>
        <StateBadge tone="warning">{t("Ước tính đường chim bay")}</StateBadge>
      </div>
      <p className="text-sm text-muted-foreground">
        {t("Xét đồng thời tải trọng (kg), thể tích (m³) và nhiều điểm thu gom. Hệ thống đề xuất loại xe tối ưu và phân biệt rõ với báo giá vận tải thực tế.")}
      </p>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label>{t("Các điểm thu gom")} ({stops.length})</Label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={stops.length >= 8}
            onClick={() => setStops((prev) => [...prev, EMPTY_PLACE])}
          >
            <Plus className="size-4" aria-hidden />
            {t("Thêm điểm thu gom")}
          </Button>
        </div>
        {stops.map((stop, idx) => (
          <div key={idx} className="space-y-2 rounded-xl border p-3">
            <div className="flex items-center justify-between gap-2">
              <strong className="text-sm">{t("Điểm thu gom")} #{idx + 1}</strong>
              {stops.length > 1 && (
                <button
                  type="button"
                  className="inline-flex items-center gap-1 text-xs text-destructive hover:underline"
                  onClick={() => setStops((prev) => prev.filter((_, i) => i !== idx))}
                >
                  <Trash2 className="size-3.5" aria-hidden />
                  {t("Xóa điểm")}
                </button>
              )}
            </div>
            <VietnamPlacePicker
              idPrefix={`est-stop-${idx}`}
              label={t("Điểm đi (nơi lấy phụ phẩm)")}
              value={stop}
              onChange={(next) => setStops((prev) => prev.map((s, i) => (i === idx ? next : s)))}
            />
          </div>
        ))}
        <VietnamPlacePicker
          idPrefix="est-dest"
          label={t("Điểm đến (nơi giao / nhà máy)")}
          value={destination}
          onChange={setDestination}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1">
          <Label htmlFor="est-weight">{t("Khối lượng (kg)")}</Label>
          <Input id="est-weight" type="number" min={1} value={weightKg} onChange={(e) => setWeightKg(e.target.value)} required />
        </div>
        <div className="space-y-1">
          <Label htmlFor="est-mat">{t("Loại phụ phẩm (tính thể tích)")}</Label>
          <Select id="est-mat" value={materialSlug} onChange={(e) => setMaterialSlug(e.target.value)}>
            {materialKeys.map((k) => (
              <option key={k} value={k}>
                {locale === "en" ? MATERIAL_BULK_DENSITY_KG_PER_M3[k].labelEn : MATERIAL_BULK_DENSITY_KG_PER_M3[k].labelVi}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="est-vol">{t("Thể tích thực tế (m³, tùy chọn)")}</Label>
          <Input id="est-vol" type="number" min={0.1} step="0.1" value={volumeOverride} onChange={(e) => setVolumeOverride(e.target.value)} placeholder={t("Tự ước tính theo khối lượng")} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="est-actual">{t("Báo giá thực tế (VND, tùy chọn)")}</Label>
          <Input id="est-actual" type="number" min={0} step={10000} value={actualQuote} onChange={(e) => setActualQuote(e.target.value)} placeholder={t("Để đối chiếu với ước tính")} />
        </div>
      </div>

      <button type="submit" className="ac-btn" disabled={routeLoading}>
        {routeLoading ? t("Đang tính tuyến...") : t("Tính & so sánh phương án")}
      </button>

      {routeMeta && routeMeta.isFallback && routeMeta.warnings.length > 0 && (
        <Alert kind="info">
          <strong>{t("Nguồn định tuyến")}: {routeMeta.provider}</strong> ({new Date(routeMeta.fetchedAt).toLocaleString("vi-VN")}) — {routeMeta.warnings[0]}
        </Alert>
      )}
      {routeMeta && !routeMeta.isFallback && (
        <Alert kind="info">
          <strong>{t("Tuyến đường bộ")}: {routeMeta.provider}</strong> · {routeMeta.distanceKm} km ({new Date(routeMeta.fetchedAt).toLocaleString("vi-VN")})
        </Alert>
      )}

      {result && !result.ok && <Alert kind="warning">{reasonLabel[result.reason]}</Alert>}
      {result && result.ok && (
        <div className="space-y-4 rounded-2xl border bg-muted/40 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-3">
            <div>
              <p className="text-xs text-muted-foreground">{t("Phương án xe đề xuất (ước tính tham khảo)")}</p>
              <p className="text-xl font-bold text-primary">
                {locale === "en" ? result.recommended.labelEn : result.recommended.labelVi} · {result.recommended.trips} {t("chuyến")}
              </p>
              <p className="text-2xl font-bold tabular-nums">{formatVND(result.recommended.totalVnd)}</p>
            </div>
            <div className="space-y-1 text-right">
              <StateBadge tone={result.recommended.limitingFactor === "volume" ? "warning" : "neutral"}>
                {limitLabel(result.recommended.limitingFactor)}
              </StateBadge>
              <p className="text-sm font-semibold tabular-nums">
                {formatVND(result.recommended.costPerKgVnd)} / kg · {result.distanceKm} km · {result.stopsCount} {t("điểm lấy")}
              </p>
              <p className="text-xs text-muted-foreground tabular-nums">
                {t("Thể tích ước tính")}: {result.volumeM3} m³ ({result.volumeSource === "manual" ? t("nhập tay") : `~${result.densityKgPerM3} kg/m³`})
              </p>
            </div>
          </div>

          {result.actualQuoteComparison && (
            <div className="grid gap-3 rounded-xl border bg-card p-3 text-sm sm:grid-cols-3">
              <div>
                <p className="text-xs text-muted-foreground">{t("Ước tính đường chim bay")}</p>
                <strong className="tabular-nums">{formatVND(result.recommended.totalVnd)}</strong>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">{t("Báo giá vận tải thực tế")}</p>
                <strong className="text-primary tabular-nums">{formatVND(result.actualQuoteComparison.carrierActualQuoteVnd)}</strong>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">{t("Chênh lệch")}</p>
                <strong className="tabular-nums">
                  {result.actualQuoteComparison.deltaVnd >= 0 ? "+" : ""}
                  {formatVND(result.actualQuoteComparison.deltaVnd)} ({result.actualQuoteComparison.deltaPct}%)
                </strong>
              </div>
            </div>
          )}

          <DataTable
            caption={t("So sánh các phương án xe")}
            head={[
              t("Loại xe"),
              t("Tải / Thể tích"),
              t("Số chuyến"),
              t("Yếu tố giới hạn"),
              t("Phí điểm dừng"),
              t("Tổng ước tính"),
              t("đ/kg"),
            ]}
          >
            {result.alternatives.map((opt, idx) => (
              <tr key={opt.vehicleClass} className={idx === 0 ? "bg-muted/40" : undefined}>
                <td>
                  <strong>{locale === "en" ? opt.labelEn : opt.labelVi}</strong>
                  {idx === 0 && <span className="ml-2"><StateBadge tone="success">{t("Tối ưu")}</StateBadge></span>}
                </td>
                <td className="tabular-nums">{opt.maxPayloadKg.toLocaleString("vi-VN")} kg / {opt.maxVolumeM3} m³</td>
                <td className="tabular-nums">{opt.trips}</td>
                <td>{limitLabel(opt.limitingFactor)}</td>
                <td className="tabular-nums">{formatVND(opt.stopFeeVnd)}</td>
                <td className="font-semibold text-primary tabular-nums">{formatVND(opt.totalVnd)}</td>
                <td className="tabular-nums">{formatVND(opt.costPerKgVnd)}</td>
              </tr>
            ))}
          </DataTable>

          <p className="text-xs text-muted-foreground">
            {t("Ước tính tham khảo theo đường chim bay — không phải báo giá vận tải chính thức")}
          </p>
        </div>
      )}
    </form>
  );
}

export function NewHubForm() {
  const { t } = useI18n();
  const toast = useToast();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [place, setPlace] = useState<PlaceValue>(EMPTY_PLACE);
  const [error, setError] = useState("");
  return (
    <form
      className="surface space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        setError("");
        if (place.lat === null || place.lng === null) {
          setError(t("Thiếu tọa độ thực tế ở điểm đi hoặc điểm đến."));
          return;
        }
        const fd = new FormData(e.currentTarget);
        const regionLabel = place.label || place.province;
        start(async () => {
          const res = await createCollectionHub({
            name: String(fd.get("name") ?? ""),
            region: regionLabel,
            areaLat: place.lat,
            areaLng: place.lng,
            capacityTons: fd.get("capacityTons"),
            acceptedCategories: [],
          });
          if (!res.ok) {
            setError(res.error);
            return;
          }
          toast(t("Đã tạo điểm tập kết."));
          (e.target as HTMLFormElement).reset();
          setPlace(EMPTY_PLACE);
          router.refresh();
        });
      }}
    >
      <h2 className="text-lg font-semibold">{t("Đăng ký điểm tập kết mới")}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <Input name="name" required placeholder={t("Tên điểm tập kết")} aria-label={t("Tên điểm tập kết")} />
        <Input name="capacityTons" type="number" min={1} step="0.1" placeholder={t("Sức chứa (tấn)")} aria-label={t("Sức chứa (tấn)")} />
      </div>
      <VietnamPlacePicker
        idPrefix="hub-place"
        label={t("Khu vực")}
        value={place}
        onChange={setPlace}
      />
      {error && <Alert kind="error">{error}</Alert>}
      <button type="submit" className="ac-btn quiet" disabled={pending}>
        {t("Tạo điểm tập kết")}
      </button>
    </form>
  );
}
