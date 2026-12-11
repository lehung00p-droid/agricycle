"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DynamicMap } from "./dynamic-map";
import type { MapPoint } from "./leaflet-map";
import { DEMO_BUYER, distanceKm, type LatLng, type ListingLocation } from "@/lib/geo";

type Buyer = LatLng & { demo: boolean };

export function ListingLocationMap({
  location,
  sellerName,
  region,
}: {
  location: ListingLocation;
  sellerName: string;
  region: string | null;
}) {
  const [buyer, setBuyer] = useState<Buyer | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function locate() {
    setError("");
    if (!navigator.geolocation) {
      setError("Trình duyệt không hỗ trợ định vị.");
      return;
    }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBuyer({ lat: pos.coords.latitude, lng: pos.coords.longitude, demo: false });
        setBusy(false);
      },
      () => {
        setError("Không lấy được vị trí. Hãy cho phép định vị hoặc dùng vị trí minh họa.");
        setBusy(false);
      },
      { enableHighAccuracy: false, timeout: 10000 }
    );
  }

  const points: MapPoint[] = [
    { id: "seller", kind: "seller", lat: location.lat, lng: location.lng, title: `Người bán: ${sellerName}`, subtitle: region ?? undefined },
  ];
  if (buyer) {
    points.push({ id: "buyer", kind: "buyer", lat: buyer.lat, lng: buyer.lng, title: buyer.demo ? "Người mua (vị trí minh họa)" : "Vị trí của bạn" });
  }

  return (
    <div className="space-y-3">
      <div className="h-64 overflow-hidden rounded-xl border sm:h-80">
        <DynamicMap points={points} line label="Bản đồ vị trí người bán và người mua" />
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <Button type="button" onClick={locate} disabled={busy}>
          {busy ? "Đang định vị..." : "Hiện vị trí của tôi"}
        </Button>
        <Button type="button" variant="outline" onClick={() => { setError(""); setBuyer({ ...DEMO_BUYER, demo: true }); }}>
          Dùng vị trí minh họa (Cần Thơ)
        </Button>
      </div>

      <p className="text-sm" aria-live="polite">
        {error && <span className="text-destructive">{error}</span>}
        {!error && buyer && (
          <span>
            Khoảng cách đường chim bay: <strong>{distanceKm(location, buyer).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} km</strong>
          </span>
        )}
      </p>
      <p className="text-xs text-muted-foreground">
        {location.estimated ? "Vị trí người bán là ước lượng theo khu vực, không phải địa chỉ chính xác." : "Vị trí người bán là vị trí khu vực gần đúng."}{" "}
        Vị trí của bạn chỉ dùng trên thiết bị này, không được gửi hay lưu trên máy chủ AgriCycle.
      </p>
    </div>
  );
}
