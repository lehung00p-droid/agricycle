"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect } from "react";
import Link from "next/link";
import { MapContainer, Marker, Polyline, Popup, TileLayer, Tooltip, useMap } from "react-leaflet";

export type MapPoint = {
  id: string;
  lat: number;
  lng: number;
  kind: "seller" | "buyer";
  title: string;
  subtitle?: string;
  href?: string;
};

// Biểu tượng dựng bằng HTML tĩnh (icon mặc định của Leaflet bị lỗi đường dẫn khi bundle).
const icon = (emoji: string, color: string) =>
  L.divIcon({
    className: "",
    html: `<span style="display:flex;height:34px;width:34px;align-items:center;justify-content:center;border-radius:9999px;background:${color};border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.35);font-size:18px">${emoji}</span>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    popupAnchor: [0, -18],
  });

const ICONS = { seller: icon("🌾", "#2f8f4e"), buyer: icon("🧑", "#2563eb") };

const VIETNAM_MAX_BOUNDS: L.LatLngBoundsExpression = [
  [8.0, 102.0],
  [23.5, 117.0],
];

const ISLAND_ICON = L.divIcon({
  className: "",
  html: '<span style="display:flex;height:26px;width:26px;align-items:center;justify-content:center;border-radius:9999px;background:#da251d;border:2px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,.4);color:#ffde00;font-size:14px;line-height:1">★</span>',
  iconSize: [26, 26],
  iconAnchor: [13, 13],
  popupAnchor: [0, -14],
});

const VIETNAM_ISLANDS: ReadonlyArray<{
  id: string;
  position: [number, number];
  name: string;
  detail: string;
}> = [
  {
    id: "hoang-sa",
    position: [16.5, 112.0],
    name: "Quần đảo Hoàng Sa (Việt Nam)",
    detail: "Huyện đảo Hoàng Sa, TP. Đà Nẵng, Việt Nam",
  },
  {
    id: "truong-sa",
    position: [10.0, 114.0],
    name: "Quần đảo Trường Sa (Việt Nam)",
    detail: "Huyện đảo Trường Sa, tỉnh Khánh Hòa, Việt Nam",
  },
];

function VietnamIslandsOverlay() {
  return (
    <>
      {VIETNAM_ISLANDS.map((island) => (
        <Marker
          key={island.id}
          position={island.position}
          icon={ISLAND_ICON}
          title={island.name}
          alt={island.name}
          zIndexOffset={1000}
        >
          <Tooltip
            permanent
            direction="bottom"
            offset={[0, 10]}
            opacity={1}
            className="vietnam-island-tooltip"
          >
            {island.name}
          </Tooltip>
          <Popup>
            <strong className="text-[#da251d]">{island.name}</strong>
            <span className="block text-xs text-slate-600">{island.detail}</span>
          </Popup>
        </Marker>
      ))}
    </>
  );
}

function FitBounds({ points }: { points: MapPoint[] }) {
  const map = useMap();
  const key = points.map((p) => `${p.lat},${p.lng}`).join("|");
  useEffect(() => {
    if (points.length === 1) map.setView([points[0].lat, points[0].lng], 11);
    else if (points.length > 1) map.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng])), { paddingTopLeft: [40, 40], paddingBottomRight: [40, 64], maxZoom: 12 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);
  return null;
}

export default function LeafletMap({ points, line = false, label }: { points: MapPoint[]; line?: boolean; label: string }) {
  return (
    <div className="relative z-0 isolate h-full w-full" role="region" aria-label={label}>
      {/* Giới hạn khung nhìn trong lãnh thổ và vùng biển Việt Nam, kèm lớp phủ khẳng định chủ quyền Hoàng Sa & Trường Sa. */}
      <MapContainer
        center={[10.2, 105.9]}
        zoom={8}
        minZoom={6}
        maxBounds={VIETNAM_MAX_BOUNDS}
        maxBoundsViscosity={1.0}
        scrollWheelZoom={false}
        className="h-full w-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, tiles HOT / <a href="https://openstreetmap.fr">OSM France</a>'
          url="https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png"
          subdomains="abc"
          maxZoom={19}
        />
        <VietnamIslandsOverlay />
        {points.map((p) => (
          <Marker key={p.id} position={[p.lat, p.lng]} icon={ICONS[p.kind]} title={p.title} alt={p.title}>
            <Popup>
              <strong>{p.title}</strong>
              {p.subtitle && <span className="block">{p.subtitle}</span>}
              {p.href && (
                <Link href={p.href} className="block font-medium underline">
                  Xem chi tiết
                </Link>
              )}
            </Popup>
          </Marker>
        ))}
        {line && points.length === 2 && (
          <Polyline positions={points.map((p) => [p.lat, p.lng] as [number, number])} pathOptions={{ color: "#2563eb", dashArray: "6 8" }} />
        )}
        <FitBounds points={points} />
      </MapContainer>
    </div>
  );
}
