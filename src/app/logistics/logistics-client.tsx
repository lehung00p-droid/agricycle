"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Truck } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/form";
import { Select } from "@/components/ui/form";
import { useI18n } from "@/lib/i18n/client";
import { useToast } from "@/components/ui/toast";
import { estimateLogisticsCost, VEHICLE_RATES, type LogisticsEstimateResult, type VehicleClass } from "@/modules/logistics/estimator";
import { createCollectionHub } from "@/modules/logistics/actions";

export function LogisticsEstimatorCard() {
  const { t, locale, formatVND } = useI18n();
  const [originLat, setOriginLat] = useState("");
  const [originLng, setOriginLng] = useState("");
  const [destLat, setDestLat] = useState("");
  const [destLng, setDestLng] = useState("");
  const [weightKg, setWeightKg] = useState("1000");
  const [vehicleClass, setVehicleClass] = useState<VehicleClass>("truck_2_5t");
  const [result, setResult] = useState<LogisticsEstimateResult | null>(null);

  const run = (e: React.FormEvent) => {
    e.preventDefault();
    const parsePair = (la: string, ln: string) => {
      if (!la.trim() || !ln.trim()) return null;
      const lat = Number(la);
      const lng = Number(ln);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
      return { lat, lng, estimated: false };
    };
    setResult(
      estimateLogisticsCost({
        origin: parsePair(originLat, originLng),
        destination: parsePair(destLat, destLng),
        weightKg: Number(weightKg),
        vehicleClass,
      })
    );
  };

  const reasonLabel: Record<string, string> = {
    MISSING_COORDS: t("Thiếu tọa độ thực tế ở điểm đi hoặc điểm đến."),
    ESTIMATED_COORDS_REJECTED: t("Không tính phí từ tọa độ ước lượng."),
    OUT_OF_BOUNDS: t("Tọa độ nằm ngoài phạm vi Việt Nam."),
    INVALID_WEIGHT: t("Khối lượng phải lớn hơn 0."),
  };

  return (
    <form onSubmit={run} className="surface space-y-4">
      <div className="flex items-center gap-2">
        <Truck className="size-5 text-primary" aria-hidden />
        <h2 className="text-xl font-semibold">{t("Ước tính chi phí vận chuyển")}</h2>
      </div>
      <p className="text-sm text-muted-foreground">
        {t("Chỉ tính khi có tọa độ hợp lệ ở cả hai đầu. Kết quả dùng khoảng cách đường chim bay tham khảo.")}
      </p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor="est-olat">{t("Vĩ độ điểm đi")}</Label>
          <Input id="est-olat" value={originLat} onChange={(e) => setOriginLat(e.target.value)} placeholder="10.04" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="est-olng">{t("Kinh độ điểm đi")}</Label>
          <Input id="est-olng" value={originLng} onChange={(e) => setOriginLng(e.target.value)} placeholder="105.75" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="est-dlat">{t("Vĩ độ điểm đến")}</Label>
          <Input id="est-dlat" value={destLat} onChange={(e) => setDestLat(e.target.value)} placeholder="10.78" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="est-dlng">{t("Kinh độ điểm đến")}</Label>
          <Input id="est-dlng" value={destLng} onChange={(e) => setDestLng(e.target.value)} placeholder="106.70" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="est-weight">{t("Khối lượng (kg)")}</Label>
          <Input id="est-weight" type="number" min={1} value={weightKg} onChange={(e) => setWeightKg(e.target.value)} required />
        </div>
        <div className="space-y-1">
          <Label htmlFor="est-veh">{t("Loại xe")}</Label>
          <Select id="est-veh" value={vehicleClass} onChange={(e) => setVehicleClass(e.target.value as VehicleClass)}>
            {(Object.keys(VEHICLE_RATES) as VehicleClass[]).map((k) => (
              <option key={k} value={k}>
                {locale === "en" ? VEHICLE_RATES[k].labelEn : VEHICLE_RATES[k].labelVi}
              </option>
            ))}
          </Select>
        </div>
      </div>
      <button type="submit" className="ac-btn">
        {t("Tính ước tính")}
      </button>
      {result && !result.ok && <Alert kind="warning">{reasonLabel[result.reason]}</Alert>}
      {result && result.ok && (
        <dl className="ledger">
          <dt>{t("Khoảng cách đường chim bay (ước tính)")}</dt>
          <dd>{result.distanceKm} km</dd>
          <dt>{t("Số chuyến dự kiến")}</dt>
          <dd>{result.trips}</dd>
          <dt>{t("Cước cơ bản")}</dt>
          <dd>{formatVND(result.baseFeeVnd)}</dd>
          <dt>{t("Cước theo km")}</dt>
          <dd>{formatVND(result.distanceFeeVnd)}</dd>
          <dt>{t("Bốc xếp tham khảo")}</dt>
          <dd>{formatVND(result.handlingFeeVnd)}</dd>
          <dt className="font-semibold text-foreground">{t("Tổng ước tính tham khảo")}</dt>
          <dd className="text-lg text-primary">{formatVND(result.totalVnd)}</dd>
        </dl>
      )}
    </form>
  );
}

export function NewHubForm() {
  const { t } = useI18n();
  const toast = useToast();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <form
      className="surface space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        setError("");
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const res = await createCollectionHub({
            name: String(fd.get("name") ?? ""),
            region: String(fd.get("region") ?? ""),
            areaLat: fd.get("areaLat"),
            areaLng: fd.get("areaLng"),
            capacityTons: fd.get("capacityTons"),
            acceptedCategories: [],
          });
          if (!res.ok) {
            setError(res.error);
            return;
          }
          toast(t("Đã tạo điểm tập kết."));
          (e.target as HTMLFormElement).reset();
          router.refresh();
        });
      }}
    >
      <h2 className="text-lg font-semibold">{t("Đăng ký điểm tập kết mới")}</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Input name="name" required placeholder={t("Tên điểm tập kết")} aria-label={t("Tên điểm tập kết")} />
        <Input name="region" required placeholder={t("Khu vực")} aria-label={t("Khu vực")} />
        <Input name="capacityTons" type="number" min={1} step="0.1" placeholder={t("Sức chứa (tấn)")} aria-label={t("Sức chứa (tấn)")} />
        <Input name="areaLat" type="number" min={8} max={23.5} step="0.1" required placeholder={t("Vĩ độ điểm đi")} aria-label={t("Vĩ độ điểm đi")} />
        <Input name="areaLng" type="number" min={102} max={117} step="0.1" required placeholder={t("Kinh độ điểm đi")} aria-label={t("Kinh độ điểm đi")} />
      </div>
      {error && <Alert kind="error">{error}</Alert>}
      <button type="submit" className="ac-btn quiet" disabled={pending}>
        {t("Tạo điểm tập kết")}
      </button>
    </form>
  );
}
