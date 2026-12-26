"use client";
import {useI18n} from "@/lib/i18n/client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useState } from "react";
import Link from "next/link";
import { MapContainer, ImageOverlay, Marker, Polyline, Popup, TileLayer, Tooltip, useMap, useMapEvents } from "react-leaflet";

export type MapPoint = {
  id: string;
  lat: number;
  lng: number;
  kind: "seller" | "buyer" | "hub";
  title: string;
  subtitle?: string;
  href?: string;
};

// Biểu tượng dựng bằng HTML tĩnh (icon mặc định của Leaflet bị lỗi đường dẫn khi bundle).
const icon=(color:string)=>L.divIcon({
  className:"map-pin",iconSize:[32,38],iconAnchor:[16,38],popupAnchor:[0,-34],
  html:'<svg viewBox="0 0 32 38" aria-hidden="true"><path d="M16 37C12 31 1 22 1 15a15 15 0 1 1 30 0c0 7-11 16-15 22Z" fill="'+color+'" stroke="#fff" stroke-width="2"/><circle cx="16" cy="15" r="5" fill="white"/></svg>'
});
const ICONS={seller:icon("#164d41"),buyer:icon("#98590c"),hub:icon("#8a5a14")};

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

function FitBounds({ points,overview }: { points: MapPoint[];overview:boolean }) {
  const map = useMap();
  const key = points.map((p) => `${p.lat},${p.lng}`).join("|");
  useEffect(() => {
    if(overview) {map.setView([13.5,map.getSize().x<540?113:109.8],6);return;}
    if (points.length === 1) map.setView([points[0].lat, points[0].lng], 11);
    else if (points.length > 1) map.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng])), { paddingTopLeft: [40, 40], paddingBottomRight: [40, 64], maxZoom: 12 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key,map,overview]);
  return null;
}

function Basemap(){
  const [detail,set]=useState(false);
  const map=useMapEvents({zoomend:()=>set(map.getZoom()>6)});
  useEffect(()=>{set(map.getZoom()>6)},[map]);
  return <><ImageOverlay url="/coast.svg" bounds={[[3,92],[30,126]]} attribution="Natural Earth" />
    {detail&&<TileLayer attribution='&copy; OpenStreetMap, HOT / OSM France' url="https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png" subdomains="abc" maxZoom={19}/>}</>
}
export default function LeafletMap({ points, line = false, label,overview=false }: { points: MapPoint[];overview?:boolean; line?: boolean; label: string }) {
  const {t:tr}=useI18n();

  return (
    <div className="relative z-0 isolate h-full w-full" role="region" aria-label={label}>
      {/* Giới hạn khung nhìn trong lãnh thổ và vùng biển Việt Nam, kèm lớp phủ khẳng định chủ quyền Hoàng Sa & Trường Sa. */}
      <MapContainer
        center={[13.5,110]}
        zoom={6}
        minZoom={6}
        maxBounds={VIETNAM_MAX_BOUNDS}
        maxBoundsViscosity={1.0}
        scrollWheelZoom={false}
        className="h-full w-full"
      >
        <Basemap/>
        <VietnamIslandsOverlay />
        {points.map((p) => (
          <Marker key={p.id} position={[p.lat, p.lng]} icon={ICONS[p.kind]} title={p.title} alt={p.title}>
            <Popup>
              <strong>{p.title}</strong>
              {p.subtitle && <span className="block">{p.subtitle}</span>}
              {p.href && (
                <Link href={p.href} className="block font-medium underline">
                  {tr("Xem chi tiết")}
                </Link>
              )}
            </Popup>
          </Marker>
        ))}
        {line && points.length === 2 && (
          <Polyline positions={points.map((p) => [p.lat, p.lng] as [number, number])} pathOptions={{ color: "#2563eb", dashArray: "6 8" }} />
        )}
        <FitBounds points={points} overview={overview}/>
      </MapContainer>
    </div>
  );
}
