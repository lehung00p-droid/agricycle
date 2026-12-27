"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Truck } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, Select } from "@/components/ui/form";
import { useI18n } from "@/lib/i18n/client";
import { useToast } from "@/components/ui/toast";
import { VietnamPlacePicker, type PlaceValue } from "@/components/domain/vietnam-place-picker";
import { estimateLogisticsCost, VEHICLE_RATES, type LogisticsEstimateResult, type VehicleClass } from "@/modules/logistics/estimator";
import { createCollectionHub } from "@/modules/logistics/actions";

const EMPTY_PLACE: PlaceValue = { label: "", province: "", lat: null, lng: null };

export function LogisticsEstimatorCard() {
  const { t, locale, formatVND } = useI18n();
  const [origin, setOrigin] = useState<PlaceValue>(EMPTY_PLACE);
  const [destination, setDestination] = useState<PlaceValue>(EMPTY_PLACE);
  const [weightKg, setWeightKg] = useState("1000");
  const [vehicleClass, setVehicleClass] = useState<VehicleClass>("truck_2_5t");
  const [result, setResult] = useState<LogisticsEstimateResult | null>(null);

  const run = (e: React.FormEvent) => {
    e.preventDefault();
    const toCoord = (p: PlaceValue) =>
      p.lat !== null && p.lng !== null && Number.isFinite(p.lat) && Number.isFinite(p.lng)
        ? { lat: p.lat, lng: p.lng, estimated: false }
        : null;
    setResult(
      estimateLogisticsCost({
        origin: toCoord(origin),
        destination: toCoord(destination),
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
        {t("Chọn tỉnh/thành (34 đơn vị sau sáp nhập), tìm xã/phường/đặc khu cụ thể hoặc dùng vị trí hiện tại để ước tính cước đường chim bay tham khảo.")}
      </p>
      <div className="space-y-4">
        <VietnamPlacePicker
          idPrefix="est-origin"
          label={t("Điểm đi (nơi lấy phụ phẩm)")}
          value={origin}
          onChange={setOrigin}
        />
        <VietnamPlacePicker
          idPrefix="est-dest"
          label={t("Điểm đến (nơi giao / nhà máy)")}
          value={destination}
          onChange={setDestination}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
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
          {(origin.label || destination.label) && (
            <>
              <dt>{t("Tuyến ước tính")}</dt>
              <dd>{origin.label || origin.province} → {destination.label || destination.province}</dd>
            </>
          )}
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
