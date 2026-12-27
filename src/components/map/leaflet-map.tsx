"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Compass, LocateFixed, Search, X } from "lucide-react";
import { MapContainer, Marker, Polyline, Popup, TileLayer, Tooltip, useMap } from "react-leaflet";
import { useI18n } from "@/lib/i18n/client";
import { inVietnamBounds, type VietnamPlace } from "@/lib/vietnam-places";

export type MapPoint = {
  id: string;
  lat: number;
  lng: number;
  kind: "seller" | "buyer" | "hub";
  title: string;
  subtitle?: string;
  href?: string;
};

type BasemapMode = "street" | "satellite" | "topo";

const icon = (color: string) =>
  L.divIcon({
    className: "map-pin",
    iconSize: [32, 38],
    iconAnchor: [16, 38],
    popupAnchor: [0, -34],
    html:
      '<svg viewBox="0 0 32 38" aria-hidden="true"><path d="M16 37C12 31 1 22 1 15a15 15 0 1 1 30 0c0 7-11 16-15 22Z" fill="' +
      color +
      '" stroke="#fff" stroke-width="2"/><circle cx="16" cy="15" r="5" fill="white"/></svg>',
  });

const ICONS = {
  seller: icon("#164d41"),
  buyer: icon("#98590c"),
  hub: icon("#8a5a14"),
};

const SEARCH_ICON = icon("#dc2626");

const USER_DOT_ICON = L.divIcon({
  className: "map-user-dot-wrap",
  iconSize: [22, 22],
  iconAnchor: [11, 11],
  html: '<span class="map-user-dot"></span>',
});

const VIETNAM_MAX_BOUNDS: L.LatLngBoundsExpression = [
  [8.0, 102.0],
  [23.5, 117.0],
];

const ISLAND_ICON = L.divIcon({
  className: "",
  html: '<span style="display:flex;height:24px;width:24px;align-items:center;justify-content:center;border-radius:9999px;background:#da251d;border:2px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,.45);color:#ffde00;font-size:13px;line-height:1">★</span>',
  iconSize: [24, 24],
  iconAnchor: [12, 12],
  popupAnchor: [0, -13],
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
    detail: "Đặc khu / Huyện đảo Hoàng Sa, TP. Đà Nẵng, Việt Nam",
  },
  {
    id: "truong-sa",
    position: [10.0, 114.0],
    name: "Quần đảo Trường Sa (Việt Nam)",
    detail: "Đặc khu / Huyện đảo Trường Sa, Tỉnh Khánh Hòa, Việt Nam",
  },
];

function VietnamIslandsOverlay() {
  const map = useMap();
  const isNarrow = map.getSize().x < 540;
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
            offset={isNarrow && island.id === "truong-sa" ? [-56, 10] : [0, 10]}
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

const VIETNAM_OVERVIEW_BOUNDS: L.LatLngBoundsExpression = [
  [8.4, 102.2],
  [23.3, 116.4],
];

function fitVietnamOverview(map: L.Map, animate = false) {
  const isMobile = map.getSize().x < 540;
  const opts: L.FitBoundsOptions = {
    paddingTopLeft: [isMobile ? 8 : 16, isMobile ? 54 : 58],
    paddingBottomRight: [isMobile ? 36 : 24, isMobile ? 56 : 44],
    animate,
  };
  map.fitBounds(VIETNAM_OVERVIEW_BOUNDS, opts);
}

function FitBounds({ points, overview }: { points: MapPoint[]; overview: boolean }) {
  const map = useMap();
  const key = points.map((p) => `${p.lat},${p.lng}`).join("|");
  useEffect(() => {
    if (overview) {
      fitVietnamOverview(map, false);
      return;
    }
    if (points.length === 1) {
      map.setView([points[0].lat, points[0].lng], 12);
    } else if (points.length > 1) {
      map.fitBounds(
        L.latLngBounds(points.map((p) => [p.lat, p.lng])),
        { paddingTopLeft: [44, 56], paddingBottomRight: [44, 68], maxZoom: 13 }
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map, overview]);
  return null;
}

function MapScaleControl() {
  const map = useMap();
  useEffect(() => {
    const scale = L.control.scale({ metric: true, imperial: false, position: "bottomleft" }).addTo(map);
    return () => {
      scale.remove();
    };
  }, [map]);
  return null;
}

function BasemapLayers({ mode }: { mode: BasemapMode }) {
  if (mode === "satellite") {
    return (
      <>
        <TileLayer
          key="esri-imagery"
          url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
          attribution="Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics"
          maxZoom={18}
        />
        <TileLayer
          key="esri-transport"
          url="https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}"
          maxZoom={18}
        />
        <TileLayer
          key="esri-boundaries"
          url="https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}"
          maxZoom={18}
        />
      </>
    );
  }
  if (mode === "topo") {
    return (
      <TileLayer
        key="esri-topo"
        url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}"
        attribution="Tiles &copy; Esri &mdash; Esri, USGS, NOAA"
        maxZoom={18}
      />
    );
  }
  return (
    <TileLayer
      key="esri-street"
      url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}"
      attribution="Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ, USGS, Intermap, NRCAN, GeoBase"
      maxZoom={18}
    />
  );
}

function MapInteractiveControls({
  mode,
  setMode,
  showSearch,
  onSelectPlace,
  onLocateUser,
}: {
  mode: BasemapMode;
  setMode: (next: BasemapMode) => void;
  showSearch: boolean;
  onSelectPlace: (place: VietnamPlace | null) => void;
  onLocateUser: (coords: [number, number]) => void;
}) {
  const map = useMap();
  const { t } = useI18n();
  const searchRef = useRef<HTMLDivElement>(null);
  const styleRef = useRef<HTMLDivElement>(null);
  const toolsRef = useRef<HTMLDivElement>(null);

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<VietnamPlace[]>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    for (const el of [searchRef.current, styleRef.current, toolsRef.current]) {
      if (el) {
        L.DomEvent.disableClickPropagation(el);
        L.DomEvent.disableScrollPropagation(el);
      }
    }
  }, [showSearch]);

  const runSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (q.length < 2) return;
    setSearching(true);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/geo/search?q=${encodeURIComponent(q)}`);
      if (!res.ok) {
        setStatusMsg(t("Không thể tìm địa chỉ lúc này. Vui lòng thử lại."));
        setResults([]);
        return;
      }
      const data = (await res.json()) as { results?: VietnamPlace[] };
      const list = data.results ?? [];
      setResults(list);
      if (list.length === 0) {
        setStatusMsg(t("Không tìm thấy địa chỉ phù hợp. Bạn có thể chọn tỉnh/thành hoặc thử từ khóa khác."));
      }
    } catch {
      setStatusMsg(t("Không thể tìm địa chỉ lúc này. Vui lòng thử lại."));
      setResults([]);
    } finally {
      setSearching(false);
    }
  };

  const selectResult = (place: VietnamPlace) => {
    setQuery(place.label);
    setResults([]);
    setStatusMsg(null);
    onSelectPlace(place);
    map.flyTo([place.lat, place.lng], 13, { duration: 0.85 });
  };

  const resetView = () => {
    fitVietnamOverview(map, true);
  };

  const locateMe = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setStatusMsg(t("Trình duyệt của bạn không hỗ trợ định vị GPS."));
      return;
    }
    setLocating(true);
    setStatusMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        if (!inVietnamBounds(latitude, longitude)) {
          setStatusMsg(t("Vị trí GPS nằm ngoài phạm vi Việt Nam."));
          setLocating(false);
          return;
        }
        onLocateUser([latitude, longitude]);
        map.flyTo([latitude, longitude], 14, { duration: 0.85 });
        setLocating(false);
      },
      () => {
        setStatusMsg(t("Không thể truy cập GPS. Hãy cho phép quyền vị trí trên trình duyệt hoặc chọn tỉnh/thành thủ công."));
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  return (
    <>
      {showSearch && (
        <div ref={searchRef} className="map-search-bar">
          <form onSubmit={runSearch} className="map-search-form" role="search">
            <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("Tìm xã, phường, tỉnh trên bản đồ...")}
              aria-label={t("Tìm xã, phường, tỉnh trên bản đồ...")}
            />
            {query && (
              <button
                type="button"
                className="map-search-clear"
                aria-label={t("Xóa")}
                onClick={() => {
                  setQuery("");
                  setResults([]);
                  setStatusMsg(null);
                  onSelectPlace(null);
                }}
              >
                <X className="size-4" aria-hidden />
              </button>
            )}
            <button type="submit" className="map-search-submit" disabled={searching} aria-label={t("Tìm địa chỉ")}>
              {searching ? "…" : t("Tìm")}
            </button>
          </form>
          {results.length > 0 && (
            <ul className="map-search-dropdown" role="listbox">
              {results.map((item) => (
                <li key={item.id}>
                  <button type="button" onClick={() => selectResult(item)}>
                    <strong>{item.label}</strong>
                    <small>
                      {item.lat.toFixed(3)}, {item.lng.toFixed(3)}
                    </small>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {statusMsg && <p className="map-search-status">{statusMsg}</p>}
        </div>
      )}

      <div ref={styleRef} className="map-style-switcher" role="group" aria-label={t("Kiểu bản đồ")}>
        {(
          [
            ["street", "Đường phố"],
            ["satellite", "Vệ tinh"],
            ["topo", "Địa hình"],
          ] as const
        ).map(([id, labelKey]) => (
          <button
            key={id}
            type="button"
            className={mode === id ? "active" : undefined}
            aria-pressed={mode === id}
            onClick={() => setMode(id)}
          >
            {t(labelKey)}
          </button>
        ))}
      </div>

      <div ref={toolsRef} className="map-quick-tools">
        <button
          type="button"
          onClick={locateMe}
          disabled={locating}
          aria-label={t("Định vị vị trí của tôi")}
          title={t("Định vị vị trí của tôi")}
        >
          <LocateFixed className="size-4" aria-hidden />
        </button>
        <button
          type="button"
          onClick={resetView}
          aria-label={t("Về toàn cảnh Việt Nam")}
          title={t("Về toàn cảnh Việt Nam")}
        >
          <Compass className="size-4" aria-hidden />
        </button>
      </div>
    </>
  );
}

export default function LeafletMap({
  points,
  line = false,
  label,
  overview = false,
}: {
  points: MapPoint[];
  overview?: boolean;
  line?: boolean;
  label: string;
}) {
  const { t: tr } = useI18n();
  const [mode, setMode] = useState<BasemapMode>("street");
  const [searchPlace, setSearchPlace] = useState<VietnamPlace | null>(null);
  const [userPos, setUserPos] = useState<[number, number] | null>(null);

  return (
    <div className="relative z-0 isolate h-full w-full" role="region" aria-label={label}>
      {/* Giới hạn khung nhìn trong lãnh thổ và vùng biển Việt Nam, kèm lớp phủ khẳng định chủ quyền Hoàng Sa & Trường Sa. */}
      <MapContainer
        center={[15.2, 109.4]}
        zoom={5}
        minZoom={5}
        maxZoom={18}
        maxBounds={VIETNAM_MAX_BOUNDS}
        maxBoundsViscosity={1.0}
        scrollWheelZoom={true}
        className="h-full w-full"
      >
        <BasemapLayers mode={mode} />
        <MapScaleControl />
        <VietnamIslandsOverlay />
        <MapInteractiveControls
          mode={mode}
          setMode={setMode}
          showSearch={overview}
          onSelectPlace={setSearchPlace}
          onLocateUser={setUserPos}
        />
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
        {searchPlace && (
          <Marker
            position={[searchPlace.lat, searchPlace.lng]}
            icon={SEARCH_ICON}
            title={searchPlace.label}
            zIndexOffset={900}
          >
            <Popup>
              <strong>{searchPlace.label}</strong>
              <span className="block text-xs text-slate-600">{tr("Kết quả tìm kiếm")}</span>
            </Popup>
          </Marker>
        )}
        {userPos && (
          <Marker position={userPos} icon={USER_DOT_ICON} title={tr("Vị trí của bạn")} zIndexOffset={950}>
            <Popup>{tr("Vị trí của bạn")}</Popup>
          </Marker>
        )}
        {line && points.length === 2 && (
          <Polyline
            positions={points.map((p) => [p.lat, p.lng] as [number, number])}
            pathOptions={{ color: "#2563eb", dashArray: "6 8" }}
          />
        )}
        <FitBounds points={points} overview={overview} />
      </MapContainer>
    </div>
  );
}
