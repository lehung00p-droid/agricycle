import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";
import {
  formatVietnamAddress,
  inVietnamBounds,
  normalizeVi,
  searchBuiltinPlaces,
  type VietnamPlace,
} from "@/lib/vietnam-places";

interface NominatimItem {
  place_id?: number | string;
  lat?: string;
  lon?: string;
  display_name?: string;
  address?: Record<string, string | undefined>;
}

export async function GET(req: NextRequest) {
  const rl = await checkRateLimit(`geo:search:${clientIp(req.headers)}`, 40, 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { error: "Quá nhiều yêu cầu tìm địa chỉ. Vui lòng thử lại sau." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 120);
  const province = (req.nextUrl.searchParams.get("province") ?? "").trim().slice(0, 80);

  if (q.length < 2) {
    return NextResponse.json(
      { results: province ? searchBuiltinPlaces("", province) : [] },
      { headers: { "Cache-Control": "public, max-age=300" } }
    );
  }

  const results: VietnamPlace[] = [];
  const seenLabels = new Set<string>();
  const addPlace = (item: VietnamPlace) => {
    const key = normalizeVi(item.label);
    if (!key || seenLabels.has(key)) return;
    seenLabels.add(key);
    results.push(item);
  };

  try {
    const searchQuery = [q, province, "Việt Nam"].filter(Boolean).join(", ");
    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("countrycodes", "vn");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("limit", "6");
    url.searchParams.set("accept-language", "vi");
    url.searchParams.set("q", searchQuery);

    const res = await fetch(url.toString(), {
      headers: { "User-Agent": "AgriCycle/1.0 (https://agricycle-vn.vercel.app)" },
      signal: AbortSignal.timeout(4500),
    });

    if (res.ok) {
      const items = (await res.json()) as NominatimItem[];
      for (const item of items) {
        const lat = Number(item.lat);
        const lng = Number(item.lon);
        if (!inVietnamBounds(lat, lng)) continue;
        const formatted = formatVietnamAddress(item.address, item.display_name ?? "");
        addPlace({
          id: `nom-${String(item.place_id ?? `${lat},${lng}`)}`,
          label: formatted.label,
          province: formatted.province || province,
          lat: Math.round(lat * 10000) / 10000,
          lng: Math.round(lng * 10000) / 10000,
          source: "nominatim",
        });
      }
    } else {
      logger.warn("geo.search.http_error", { status: res.status });
    }
  } catch (err) {
    logger.warn("geo.search.fallback", { reason: err instanceof Error ? err.name : "error" });
  }

  if (results.length < 3) {
    for (const p of searchBuiltinPlaces(q, province)) {
      addPlace(p);
    }
  }

  return NextResponse.json(
    { results: results.slice(0, 6) },
    { headers: { "Cache-Control": "public, max-age=300" } }
  );
}
