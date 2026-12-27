import { NextRequest, NextResponse } from "next/server";
import { distanceKm } from "@/lib/geo";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";
import {
  formatVietnamAddress,
  inVietnamBounds,
  VIETNAM_PROVINCES,
  type VietnamPlace,
} from "@/lib/vietnam-places";

interface NominatimReverse {
  place_id?: number | string;
  display_name?: string;
  address?: Record<string, string | undefined>;
}

export async function GET(req: NextRequest) {
  const rl = await checkRateLimit(`geo:reverse:${clientIp(req.headers)}`, 30, 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { error: "Quá nhiều yêu cầu xác định vị trí. Vui lòng thử lại sau." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const latRaw = req.nextUrl.searchParams.get("lat");
  const lngRaw = req.nextUrl.searchParams.get("lng");
  const lat = Number(latRaw);
  const lng = Number(lngRaw);
  if (!latRaw || !lngRaw || !inVietnamBounds(lat, lng)) {
    return NextResponse.json({ error: "Tọa độ nằm ngoài phạm vi Việt Nam hoặc không hợp lệ." }, { status: 400 });
  }

  const roundedLat = Math.round(lat * 10000) / 10000;
  const roundedLng = Math.round(lng * 10000) / 10000;

  let place: VietnamPlace | null = null;
  try {
    const url = new URL("https://nominatim.openstreetmap.org/reverse");
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("accept-language", "vi");
    url.searchParams.set("lat", String(roundedLat));
    url.searchParams.set("lon", String(roundedLng));

    const res = await fetch(url.toString(), {
      headers: { "User-Agent": "AgriCycle/1.0 (https://agricycle-vn.vercel.app)" },
      signal: AbortSignal.timeout(4500),
    });

    if (res.ok) {
      const data = (await res.json()) as NominatimReverse;
      const formatted = formatVietnamAddress(data.address, data.display_name ?? "");
      if (formatted.label) {
        place = {
          id: `gps-${String(data.place_id ?? `${roundedLat},${roundedLng}`)}`,
          label: formatted.label,
          province: formatted.province,
          lat: roundedLat,
          lng: roundedLng,
          source: "gps",
        };
      }
    } else {
      logger.warn("geo.reverse.http_error", { status: res.status });
    }
  } catch (err) {
    logger.warn("geo.reverse.fallback", { reason: err instanceof Error ? err.name : "error" });
  }

  if (!place) {
    let nearest = VIETNAM_PROVINCES[0];
    let best = Number.POSITIVE_INFINITY;
    for (const p of VIETNAM_PROVINCES) {
      const d = distanceKm({ lat: roundedLat, lng: roundedLng }, { lat: p.lat, lng: p.lng });
      if (d < best) {
        best = d;
        nearest = p;
      }
    }
    place = {
      id: `gps-${nearest.code}`,
      label: `Gần ${nearest.name}`,
      province: nearest.name,
      lat: roundedLat,
      lng: roundedLng,
      source: "gps",
    };
  }

  return NextResponse.json({ place });
}
