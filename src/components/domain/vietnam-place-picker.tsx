"use client";

import { useState } from "react";
import { CheckCircle2, LocateFixed, MapPin, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/form";
import { useI18n } from "@/lib/i18n/client";
import {
  findProvinceByName,
  inVietnamBounds,
  VIETNAM_PROVINCES,
  type VietnamPlace,
} from "@/lib/vietnam-places";

export interface PlaceValue {
  label: string;
  province: string;
  lat: number | null;
  lng: number | null;
}

export function VietnamPlacePicker({
  idPrefix,
  label,
  value,
  onChange,
  allowManualCoords = true,
}: {
  idPrefix: string;
  label: string;
  value: PlaceValue;
  onChange: (next: PlaceValue) => void;
  allowManualCoords?: boolean;
}) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<VietnamPlace[]>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchedOnce, setSearchedOnce] = useState(false);

  const handleProvinceChange = (provinceName: string) => {
    setError(null);
    setResults([]);
    setSearchedOnce(false);
    if (!provinceName) {
      onChange({ label: "", province: "", lat: null, lng: null });
      return;
    }
    const found = findProvinceByName(provinceName);
    if (!found) {
      onChange({ ...value, province: provinceName });
      return;
    }
    onChange({
      label: found.name,
      province: found.name,
      lat: found.lat,
      lng: found.lng,
    });
  };

  const runSearch = async () => {
    const trimmed = query.trim();
    if (trimmed.length < 2 && !value.province) {
      setResults([]);
      setSearchedOnce(true);
      return;
    }
    setError(null);
    setSearching(true);
    setSearchedOnce(true);
    try {
      const params = new URLSearchParams();
      if (trimmed) params.set("q", trimmed);
      if (value.province) params.set("province", value.province);
      const res = await fetch(`/api/geo/search?${params.toString()}`);
      if (!res.ok) {
        setError(t("Không thể tìm địa chỉ lúc này. Vui lòng thử lại."));
        setResults([]);
        return;
      }
      const data = (await res.json()) as { results?: VietnamPlace[] };
      setResults(data.results ?? []);
    } catch {
      setError(t("Không thể tìm địa chỉ lúc này. Vui lòng thử lại."));
      setResults([]);
    } finally {
      setSearching(false);
    }
  };

  const pickPlace = (place: VietnamPlace) => {
    setError(null);
    setResults([]);
    setSearchedOnce(false);
    setQuery(place.label);
    onChange({
      label: place.label,
      province: place.province || value.province,
      lat: place.lat,
      lng: place.lng,
    });
  };

  const useCurrentGps = () => {
    setError(null);
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setError(t("Trình duyệt của bạn không hỗ trợ định vị GPS."));
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        if (!inVietnamBounds(latitude, longitude)) {
          setError(t("Vị trí GPS nằm ngoài phạm vi Việt Nam."));
          setLocating(false);
          return;
        }
        try {
          const res = await fetch(
            `/api/geo/reverse?lat=${encodeURIComponent(latitude)}&lng=${encodeURIComponent(longitude)}`
          );
          if (!res.ok) {
            onChange({
              label: `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`,
              province: value.province,
              lat: Math.round(latitude * 10000) / 10000,
              lng: Math.round(longitude * 10000) / 10000,
            });
            return;
          }
          const data = (await res.json()) as { place?: VietnamPlace };
          if (data.place) {
            setQuery(data.place.label);
            setResults([]);
            setSearchedOnce(false);
            onChange({
              label: data.place.label,
              province: data.place.province,
              lat: data.place.lat,
              lng: data.place.lng,
            });
          }
        } catch {
          setError(t("Không thể tìm địa chỉ lúc này. Vui lòng thử lại."));
        } finally {
          setLocating(false);
        }
      },
      () => {
        setError(t("Không thể truy cập GPS. Hãy cho phép quyền vị trí trên trình duyệt hoặc chọn tỉnh/thành thủ công."));
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  const clearPlace = () => {
    setQuery("");
    setResults([]);
    setSearchedOnce(false);
    setError(null);
    onChange({ label: "", province: "", lat: null, lng: null });
  };

  const hasCoords = value.lat !== null && value.lng !== null && Number.isFinite(value.lat) && Number.isFinite(value.lng);

  return (
    <div className="place-picker">
      <div className="place-picker-head">
        <span className="place-picker-title">
          <MapPin className="size-4 text-primary" aria-hidden />
          {label}
        </span>
        <button
          type="button"
          className="ac-btn quiet place-gps-btn"
          onClick={useCurrentGps}
          disabled={locating}
        >
          <LocateFixed className="size-4" aria-hidden />
          {locating ? t("Đang định vị...") : t("Vị trí hiện tại")}
        </button>
      </div>

      <div className="place-picker-grid">
        <div className="space-y-1">
          <Label htmlFor={`${idPrefix}-province`}>{t("Tỉnh / Thành phố")}</Label>
          <Select
            id={`${idPrefix}-province`}
            value={value.province}
            onChange={(e) => handleProvinceChange(e.target.value)}
          >
            <option value="">{t("— Chọn tỉnh / thành phố (34 đơn vị) —")}</option>
            {VIETNAM_PROVINCES.map((p) => (
              <option key={p.code} value={p.name}>
                {p.name}
              </option>
            ))}
          </Select>
        </div>

        <div className="space-y-1">
          <Label htmlFor={`${idPrefix}-query`}>{t("Xã / Phường / Đặc khu")}</Label>
          <div className="place-search-row">
            <Input
              id={`${idPrefix}-query`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void runSearch();
                }
              }}
              placeholder={t("VD: Xã Cam Lâm, Phường Ninh Kiều...")}
              autoComplete="off"
            />
            <button
              type="button"
              className="ac-btn quiet place-search-btn"
              onClick={() => void runSearch()}
              disabled={searching}
            >
              <Search className="size-4" aria-hidden />
              <span>{searching ? t("Đang tìm...") : t("Tìm địa chỉ")}</span>
            </button>
          </div>
        </div>
      </div>

      {results.length > 0 && (
        <ul className="place-results" role="listbox" aria-label={label}>
          {results.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className="place-result-item"
                onClick={() => pickPlace(item)}
              >
                <MapPin className="size-4 shrink-0 text-primary" aria-hidden />
                <span className="min-w-0 flex-1">
                  <strong>{item.label}</strong>
                  <small>
                    {item.lat.toFixed(3)}, {item.lng.toFixed(3)}
                  </small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {searchedOnce && !searching && !error && results.length === 0 && (
        <p className="text-xs text-muted-foreground">
          {t("Không tìm thấy địa chỉ phù hợp. Bạn có thể chọn tỉnh/thành hoặc thử từ khóa khác.")}
        </p>
      )}

      {error && (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      )}

      {hasCoords && (
        <div className="place-selected">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">
            <strong>{value.label || value.province || t("Đã chọn vị trí")}</strong>
            <small>
              ({value.lat?.toFixed(4)}, {value.lng?.toFixed(4)})
            </small>
          </span>
          <button
            type="button"
            className="icon-btn place-clear-btn"
            onClick={clearPlace}
            aria-label={t("Xóa")}
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      )}

      {allowManualCoords && (
        <details className="place-advanced">
          <summary>{t("Nhập tọa độ thủ công (tùy chọn)")}</summary>
          <div className="mt-2 grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor={`${idPrefix}-lat`}>{t("Vĩ độ")}</Label>
              <Input
                id={`${idPrefix}-lat`}
                type="number"
                step="any"
                min={8}
                max={23.5}
                value={value.lat ?? ""}
                onChange={(e) =>
                  onChange({
                    ...value,
                    lat: e.target.value === "" ? null : Number(e.target.value),
                  })
                }
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`${idPrefix}-lng`}>{t("Kinh độ")}</Label>
              <Input
                id={`${idPrefix}-lng`}
                type="number"
                step="any"
                min={102}
                max={117}
                value={value.lng ?? ""}
                onChange={(e) =>
                  onChange({
                    ...value,
                    lng: e.target.value === "" ? null : Number(e.target.value),
                  })
                }
              />
            </div>
          </div>
        </details>
      )}
    </div>
  );
}
