import { distanceKm, type LatLng } from "@/lib/geo";

export type CoordPrecision = "exact_verified" | "area_rounded" | "estimated" | "unknown";
export type RoutingProviderName = "osrm" | "ors" | "disabled";
export type FallbackReason =
  | "PROVIDER_UNCONFIGURED"
  | "TIMEOUT"
  | "NO_ROUTE"
  | "PROVIDER_ERROR";

export interface RouteCoord extends LatLng {
  precision?: CoordPrecision;
}

export interface ResolveRouteInput {
  origin: RouteCoord;
  destination: RouteCoord;
  provider?: RoutingProviderName;
  providerUrl?: string;
  apiKey?: string;
  timeoutMs?: number;
  bypassCache?: boolean;
}

export interface ResolveRouteResult {
  ok: true;
  distanceKm: number;
  durationMin: number | null;
  distanceMethod: "road_route" | "haversine_straight_line";
  provider: string;
  isFallback: boolean;
  fallbackReason: FallbackReason | null;
  cached: boolean;
  fetchedAt: string;
  canConfirmBindingFreight: boolean;
  warnings: string[];
}

export interface ResolveRouteError {
  ok: false;
  error: "OUT_OF_BOUNDS" | "INVALID_COORDS";
}

interface CacheEntry {
  value: ResolveRouteResult;
  expiresAt: number;
}

const ROUTE_CACHE = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 10 * 60 * 1000;

export function clearRouteCache(): void {
  ROUTE_CACHE.clear();
}

function inVietnamBounds(p: LatLng): boolean {
  return (
    Number.isFinite(p.lat) &&
    Number.isFinite(p.lng) &&
    p.lat >= 8 &&
    p.lat <= 23.5 &&
    p.lng >= 102 &&
    p.lng <= 117
  );
}

function cacheKey(origin: RouteCoord, destination: RouteCoord, provider: string): string {
  return `${provider}:${origin.lat.toFixed(4)},${origin.lng.toFixed(4)}->${destination.lat.toFixed(4)},${destination.lng.toFixed(4)}`;
}

function buildFallback(
  origin: RouteCoord,
  destination: RouteCoord,
  reason: FallbackReason,
  fetchedAt: string,
  extraWarnings: string[] = []
): ResolveRouteResult {
  const straightKm = Math.round(distanceKm(origin, destination) * 100) / 100;
  const reasonMsg: Record<FallbackReason, string> = {
    PROVIDER_UNCONFIGURED: "Chưa cấu hình nhà cung cấp tuyến đường bộ — đang dùng khoảng cách đường chim bay tham khảo.",
    TIMEOUT: "Nhà cung cấp tuyến đường bộ phản hồi quá hạn — tạm dùng khoảng cách đường chim bay tham khảo.",
    NO_ROUTE: "Không tìm được tuyến đường bộ phù hợp giữa hai điểm — tạm dùng khoảng cách đường chim bay để cảnh báo.",
    PROVIDER_ERROR: "Không kết nối được dịch vụ định tuyến đường bộ — tạm dùng khoảng cách đường chim bay tham khảo.",
  };
  return {
    ok: true,
    distanceKm: straightKm,
    durationMin: null,
    distanceMethod: "haversine_straight_line",
    provider: "haversine_fallback",
    isFallback: true,
    fallbackReason: reason,
    cached: false,
    fetchedAt,
    canConfirmBindingFreight: false,
    warnings: [reasonMsg[reason], ...extraWarnings],
  };
}

/**
 * Road-route provider adapter with timeout, in-memory TTL cache, Vietnam bounds check,
 * coordinate precision guard, and transparent Haversine fallback.
 */
export async function resolveRoute(
  input: ResolveRouteInput,
  fetchImpl: typeof fetch = fetch
): Promise<ResolveRouteResult | ResolveRouteError> {
  const { origin, destination } = input;
  if (
    !origin ||
    !destination ||
    !Number.isFinite(origin.lat) ||
    !Number.isFinite(origin.lng) ||
    !Number.isFinite(destination.lat) ||
    !Number.isFinite(destination.lng)
  ) {
    return { ok: false, error: "INVALID_COORDS" };
  }
  if (!inVietnamBounds(origin) || !inVietnamBounds(destination)) {
    return { ok: false, error: "OUT_OF_BOUNDS" };
  }

  const originPrecision: CoordPrecision = origin.precision ?? "exact_verified";
  const destPrecision: CoordPrecision = destination.precision ?? "exact_verified";
  const precisionWarnings: string[] = [];
  const hasImpreciseCoord = originPrecision !== "exact_verified" || destPrecision !== "exact_verified";
  if (hasImpreciseCoord) {
    precisionWarnings.push(
      "Tọa độ ở mức làm tròn khu vực hoặc ước lượng — KHÔNG dùng để khẳng định cước vận tải chính thức."
    );
  }

  const envProvider = (process.env.ROUTING_PROVIDER || "disabled").trim().toLowerCase();
  const provider: RoutingProviderName =
    input.provider ??
    (envProvider === "osrm" || envProvider === "ors" ? envProvider : "disabled");
  const providerUrl = (input.providerUrl ?? process.env.ROUTING_PROVIDER_URL ?? "").trim().replace(/\/$/, "");
  const apiKey = (input.apiKey ?? process.env.ROUTING_API_KEY ?? "").trim();
  const timeoutMs = Math.max(500, Math.min(15000, input.timeoutMs ?? Number(process.env.ROUTING_TIMEOUT_MS || 4000)));
  const fetchedAt = new Date().toISOString();

  if (provider === "disabled" || !providerUrl || (provider === "ors" && !apiKey)) {
    return buildFallback(origin, destination, "PROVIDER_UNCONFIGURED", fetchedAt, precisionWarnings);
  }

  const key = cacheKey(origin, destination, provider);
  if (!input.bypassCache) {
    const hit = ROUTE_CACHE.get(key);
    if (hit && hit.expiresAt > Date.now()) {
      return {
        ...hit.value,
        cached: true,
        canConfirmBindingFreight: !hit.value.isFallback && !hasImpreciseCoord,
        warnings: hasImpreciseCoord
          ? [...new Set([...hit.value.warnings, ...precisionWarnings])]
          : hit.value.warnings,
      };
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let distKm: number | null = null;
    let durationMin: number | null = null;

    if (provider === "osrm") {
      const url = `${providerUrl}/route/v1/driving/${origin.lng},${origin.lat};${destination.lng},${destination.lat}?overview=false`;
      const res = await fetchImpl(url, { method: "GET", signal: controller.signal });
      if (!res.ok) {
        return buildFallback(origin, destination, res.status === 404 ? "NO_ROUTE" : "PROVIDER_ERROR", fetchedAt, precisionWarnings);
      }
      const data = (await res.json()) as { code?: string; routes?: { distance?: number; duration?: number }[] };
      const r = data.routes?.[0];
      if (data.code !== "Ok" || !r || typeof r.distance !== "number") {
        return buildFallback(origin, destination, "NO_ROUTE", fetchedAt, precisionWarnings);
      }
      distKm = Math.round((r.distance / 1000) * 100) / 100;
      durationMin = typeof r.duration === "number" ? Math.round(r.duration / 60) : null;
    } else if (provider === "ors") {
      const url = `${providerUrl}/v2/directions/driving-hgv`;
      const res = await fetchImpl(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: apiKey,
        },
        body: JSON.stringify({
          coordinates: [
            [origin.lng, origin.lat],
            [destination.lng, destination.lat],
          ],
        }),
        signal: controller.signal,
      });
      if (!res.ok) {
        return buildFallback(origin, destination, res.status === 404 ? "NO_ROUTE" : "PROVIDER_ERROR", fetchedAt, precisionWarnings);
      }
      const data = (await res.json()) as {
        routes?: { summary?: { distance?: number; duration?: number } }[];
      };
      const summary = data.routes?.[0]?.summary;
      if (!summary || typeof summary.distance !== "number") {
        return buildFallback(origin, destination, "NO_ROUTE", fetchedAt, precisionWarnings);
      }
      distKm = Math.round((summary.distance / 1000) * 100) / 100;
      durationMin = typeof summary.duration === "number" ? Math.round(summary.duration / 60) : null;
    }

    if (distKm === null) {
      return buildFallback(origin, destination, "NO_ROUTE", fetchedAt, precisionWarnings);
    }

    const result: ResolveRouteResult = {
      ok: true,
      distanceKm: distKm,
      durationMin,
      distanceMethod: "road_route",
      provider,
      isFallback: false,
      fallbackReason: null,
      cached: false,
      fetchedAt,
      canConfirmBindingFreight: !hasImpreciseCoord,
      warnings: precisionWarnings,
    };
    ROUTE_CACHE.set(key, { value: result, expiresAt: Date.now() + CACHE_TTL_MS });
    return result;
  } catch (err) {
    const isAbort = err instanceof Error && (err.name === "AbortError" || /abort|timeout/i.test(err.message));
    return buildFallback(origin, destination, isAbort ? "TIMEOUT" : "PROVIDER_ERROR", fetchedAt, precisionWarnings);
  } finally {
    clearTimeout(timer);
  }
}
