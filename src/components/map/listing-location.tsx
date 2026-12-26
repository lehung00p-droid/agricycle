"use client";
import {useI18n} from "@/lib/i18n/client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DynamicMap } from "./dynamic-map";
import type { MapPoint } from "./leaflet-map";
import { type LatLng, type ListingLocation } from "@/lib/geo";

type Buyer = LatLng;

export function ListingLocationMap({
  location,
  sellerName,
  region,
}: {
  location: ListingLocation;
  sellerName: string;
  region: string | null;
}) {
  const {t:tr}=useI18n();

  const [buyer, setBuyer] = useState<Buyer | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function locate() {
    setError("");
    if (!navigator.geolocation) {
      setError(tr("Trình duyệt không hỗ trợ định vị."));
      return;
    }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBuyer({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setBusy(false);
      },
      () => {
        setError(tr("Không lấy được vị trí. Hãy cho phép định vị."));
        setBusy(false);
      },
      { enableHighAccuracy: false, timeout: 10000 }
    );
  }

  const points: MapPoint[] = [
    { id: "seller", kind: "seller", lat: location.lat, lng: location.lng, title: `${tr("Người bán")}: ${sellerName}`, subtitle: region ?? undefined },
  ];
  if (buyer) {
    points.push({ id: "buyer", kind: "buyer", lat: buyer.lat, lng: buyer.lng, title: tr("Vị trí của bạn") });
  }

  return (
    <div className="space-y-3">
      <div className="h-64 overflow-hidden rounded-xl border sm:h-80">
        <DynamicMap points={points} label={tr("Bản đồ vị trí người bán và người mua")} />
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <Button type="button" onClick={locate} disabled={busy}>
          {busy ? tr("Đang định vị...") : tr("Hiện vị trí của tôi")}
        </Button>
      </div>

      <p className="text-sm" aria-live="polite">
        {error && <span className="text-destructive">{error}</span>}
      </p>
      <p className="text-xs text-muted-foreground">
        {tr("Điểm công khai là khu vực do người bán chia sẻ, đã làm tròn đến 0,1°. Không dùng để định tuyến.")}{" "}
        {tr("Vị trí của bạn chỉ dùng trên thiết bị này, không được gửi hay lưu trên máy chủ AgriCycle.")}
      </p>
    </div>
  );
}
