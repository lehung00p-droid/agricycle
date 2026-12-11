export type LatLng = { lat: number; lng: number };

/** Vị trí gần đúng của một tin đăng. `estimated` = suy ra từ tên khu vực, không phải tọa độ thật. */
export type ListingLocation = LatLng & { estimated: boolean };

/** Tâm gần đúng của các tỉnh/vùng (đủ dùng để hiển thị minh họa). Tên không dấu, chữ thường. */
const CENTERS: [string, number, number][] = [
  ["can tho", 10.0452, 105.7469],
  ["dong thap", 10.4938, 105.6882],
  ["an giang", 10.5216, 105.1259],
  ["tien giang", 10.4493, 106.342],
  ["long an", 10.6956, 106.2431],
  ["ben tre", 10.2434, 106.3756],
  ["hau giang", 9.7579, 105.6413],
  ["vinh long", 10.2397, 105.9572],
  ["tra vinh", 9.8127, 106.2993],
  ["soc trang", 9.6025, 105.9739],
  ["bac lieu", 9.2941, 105.7278],
  ["ca mau", 9.1527, 105.1961],
  ["kien giang", 10.0125, 105.0809],
  ["tay ninh", 11.3352, 106.1099],
  ["binh duong", 11.3254, 106.477],
  ["binh phuoc", 11.7512, 106.7235],
  ["dong nai", 11.0686, 107.1676],
  ["vung tau", 10.5417, 107.243],
  ["ho chi minh", 10.7769, 106.7009],
  ["dak lak", 12.71, 108.2378],
  ["dak nong", 12.2646, 107.6098],
  ["gia lai", 13.8079, 108.1094],
  ["kon tum", 14.3497, 108.0005],
  ["lam dong", 11.5753, 108.1429],
  ["ha noi", 21.0285, 105.8542],
  ["da nang", 16.0544, 108.2022],
  ["tay nguyen", 12.67, 108.05],
  ["cuu long", 10.0452, 105.7469],
  ["mien tay", 10.0452, 105.7469],
  ["nam bo", 10.7, 106.3],
];

/** Khung miền Tây / Nam Bộ cho khu vực không nhận ra. */
const SOUTH = { latMin: 9.5, latMax: 10.9, lngMin: 105.2, lngMax: 106.6 };

/** Điểm "người mua" minh họa khi không lấy được vị trí thật (trung tâm Cần Thơ). */
export const DEMO_BUYER: LatLng = { lat: 10.0302, lng: 105.7706 };

const strip = (s: string) =>
  s
    .toLowerCase()
    .replace(/đ/g, "d")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

/** Số giả ngẫu nhiên [0,1) ổn định theo chuỗi (cùng tin đăng luôn ra cùng vị trí). */
export function hash01(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

export function locateListing(
  l: { id: string; region: string | null; lat?: number | null; lng?: number | null }
): ListingLocation {
  if (typeof l.lat === "number" && typeof l.lng === "number") return { lat: l.lat, lng: l.lng, estimated: false };
  const a = hash01(`${l.id}:lat`);
  const b = hash01(`${l.id}:lng`);
  const region = strip(l.region ?? "");
  const hit = region ? CENTERS.find(([name]) => region.includes(name)) : undefined;
  if (hit) {
    // Rải quanh tâm tỉnh khoảng ±8 km để các tin không chồng lên nhau.
    return { lat: hit[1] + (a - 0.5) * 0.15, lng: hit[2] + (b - 0.5) * 0.15, estimated: true };
  }
  return {
    lat: SOUTH.latMin + a * (SOUTH.latMax - SOUTH.latMin),
    lng: SOUTH.lngMin + b * (SOUTH.lngMax - SOUTH.lngMin),
    estimated: true,
  };
}

/** Khoảng cách đường chim bay (km). */
export function distanceKm(p: LatLng, q: LatLng): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(q.lat - p.lat) / 2) ** 2 +
    Math.cos(rad(p.lat)) * Math.cos(rad(q.lat)) * Math.sin(rad(q.lng - p.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
