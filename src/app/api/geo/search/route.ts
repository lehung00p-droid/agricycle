import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";
import {
  findProvinceByName,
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

async function queryNominatim(searchQuery: string): Promise<NominatimItem[]> {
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
  if (!res.ok) {
    logger.warn("geo.search.http_error", { status: res.status });
    return [];
  }
  return (await res.json()) as NominatimItem[];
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
  const provinceInput = (req.nextUrl.searchParams.get("province") ?? "").trim().slice(0, 80);
  const selectedProvince = findProvinceByName(provinceInput);
  const officialProvince = selectedProvince?.name ?? provinceInput;

  if (q.length < 2) {
    return NextResponse.json(
      { results: officialProvince ? searchBuiltinPlaces("", officialProvince) : [] },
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
    const bareProvince = officialProvince.replace(/^TP\.\s*/i, "");
    let items = await queryNominatim([q, bareProvince, "Việt Nam"].filter(Boolean).join(", "));

    // If a merged province returned no direct OSM hits (e.g. commune still tagged under a former province name in OSM),
    // query across Vietnam and keep results that resolve into the selected official province.
    if (items.length === 0 && selectedProvince) {
      const broad = await queryNominatim(`${q}, Việt Nam`);
      items = broad.filter((item) => {
        const formatted = formatVietnamAddress(item.address, item.display_name ?? "");
        return normalizeVi(formatted.province) === normalizeVi(selectedProvince.name);
      });
    }

    for (const item of items) {
      const lat = Number(item.lat);
      const lng = Number(item.lon);
      if (!inVietnamBounds(lat, lng)) continue;
      const formatted = formatVietnamAddress(item.address, item.display_name ?? "");
      addPlace({
        id: `nom-${String(item.place_id ?? `${lat},${lng}`)}`,
        label: formatted.label,
        province: formatted.province || officialProvince,
        lat: Math.round(lat * 10000) / 10000,
        lng: Math.round(lng * 10000) / 10000,
        source: "nominatim",
      });
    }
  } catch (err) {
    logger.warn("geo.search.fallback", { reason: err instanceof Error ? err.name : "error" });
  }

  if (results.length < 3) {
    for (const p of searchBuiltinPlaces(q, officialProvince)) {
      addPlace(p);
    }
  }

  return NextResponse.json(
    { results: results.slice(0, 6) },
    { headers: { "Cache-Control": "public, max-age=300" } }
  );
}
