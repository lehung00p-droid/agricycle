export interface VietnamPlace {
  id: string;
  label: string;
  province: string;
  lat: number;
  lng: number;
  source: "catalog" | "nominatim" | "gps";
}

export interface VietnamProvince {
  code: string;
  name: string;
  lat: number;
  lng: number;
}

/** Real center coordinates for all 63 provinces/municipalities of Vietnam. */
export const VIETNAM_PROVINCES: VietnamProvince[] = [
  { code: "HN", name: "Hà Nội", lat: 21.0285, lng: 105.8542 },
  { code: "HCM", name: "TP. Hồ Chí Minh", lat: 10.7769, lng: 106.7009 },
  { code: "CT", name: "Cần Thơ", lat: 10.0452, lng: 105.7469 },
  { code: "DN", name: "Đà Nẵng", lat: 16.0544, lng: 108.2022 },
  { code: "HP", name: "Hải Phòng", lat: 20.8449, lng: 106.6881 },
  { code: "KH", name: "Khánh Hòa", lat: 12.2388, lng: 109.1967 },
  { code: "AG", name: "An Giang", lat: 10.5216, lng: 105.1259 },
  { code: "BRVT", name: "Bà Rịa - Vũng Tàu", lat: 10.4114, lng: 107.1362 },
  { code: "BG", name: "Bắc Giang", lat: 21.2731, lng: 106.1946 },
  { code: "BK", name: "Bắc Kạn", lat: 22.147, lng: 105.8348 },
  { code: "BL", name: "Bạc Liêu", lat: 9.2941, lng: 105.7216 },
  { code: "BN", name: "Bắc Ninh", lat: 21.1861, lng: 106.0763 },
  { code: "BT", name: "Bến Tre", lat: 10.2434, lng: 106.3756 },
  { code: "BDN", name: "Bình Định", lat: 13.782, lng: 109.2197 },
  { code: "BD", name: "Bình Dương", lat: 11.1667, lng: 106.6667 },
  { code: "BP", name: "Bình Phước", lat: 11.5349, lng: 106.8832 },
  { code: "BTH", name: "Bình Thuận", lat: 10.9289, lng: 108.1021 },
  { code: "CM", name: "Cà Mau", lat: 9.1769, lng: 105.1524 },
  { code: "CB", name: "Cao Bằng", lat: 22.6657, lng: 106.2579 },
  { code: "DL", name: "Đắk Lắk", lat: 12.6667, lng: 108.05 },
  { code: "DNO", name: "Đắk Nông", lat: 12.0042, lng: 107.6907 },
  { code: "DB", name: "Điện Biên", lat: 21.386, lng: 103.023 },
  { code: "DNA", name: "Đồng Nai", lat: 10.9574, lng: 106.8427 },
  { code: "DT", name: "Đồng Tháp", lat: 10.4602, lng: 105.632 },
  { code: "GL", name: "Gia Lai", lat: 13.9833, lng: 108.0 },
  { code: "HG", name: "Hà Giang", lat: 22.8233, lng: 104.9836 },
  { code: "HNA", name: "Hà Nam", lat: 20.5411, lng: 105.9139 },
  { code: "HT", name: "Hà Tĩnh", lat: 18.3428, lng: 105.9057 },
  { code: "HD", name: "Hải Dương", lat: 20.9373, lng: 106.3146 },
  { code: "HGI", name: "Hậu Giang", lat: 9.7845, lng: 105.4701 },
  { code: "HB", name: "Hòa Bình", lat: 20.8133, lng: 105.3383 },
  { code: "HY", name: "Hưng Yên", lat: 20.6464, lng: 106.0511 },
  { code: "KG", name: "Kiên Giang", lat: 10.0125, lng: 105.0809 },
  { code: "KT", name: "Kon Tum", lat: 14.3545, lng: 108.0076 },
  { code: "LCH", name: "Lai Châu", lat: 22.3964, lng: 103.4582 },
  { code: "LD", name: "Lâm Đồng", lat: 11.9404, lng: 108.4583 },
  { code: "LS", name: "Lạng Sơn", lat: 21.8537, lng: 106.7615 },
  { code: "LC", name: "Lào Cai", lat: 22.4856, lng: 103.9707 },
  { code: "LA", name: "Long An", lat: 10.5364, lng: 106.4133 },
  { code: "ND", name: "Nam Định", lat: 20.4388, lng: 106.1621 },
  { code: "NA", name: "Nghệ An", lat: 18.6796, lng: 105.6813 },
  { code: "NB", name: "Ninh Bình", lat: 20.2506, lng: 105.9745 },
  { code: "NT", name: "Ninh Thuận", lat: 11.5643, lng: 108.9886 },
  { code: "PT", name: "Phú Thọ", lat: 21.3228, lng: 105.402 },
  { code: "PY", name: "Phú Yên", lat: 13.0955, lng: 109.3209 },
  { code: "QB", name: "Quảng Bình", lat: 17.4689, lng: 106.6223 },
  { code: "QNA", name: "Quảng Nam", lat: 15.5736, lng: 108.474 },
  { code: "QNG", name: "Quảng Ngãi", lat: 15.1214, lng: 108.8044 },
  { code: "QN", name: "Quảng Ninh", lat: 20.9505, lng: 107.0734 },
  { code: "QT", name: "Quảng Trị", lat: 16.8163, lng: 107.1003 },
  { code: "ST", name: "Sóc Trăng", lat: 9.6025, lng: 105.9739 },
  { code: "SL", name: "Sơn La", lat: 21.3256, lng: 103.9188 },
  { code: "TN", name: "Tây Ninh", lat: 11.31, lng: 106.0983 },
  { code: "TB", name: "Thái Bình", lat: 20.4463, lng: 106.3366 },
  { code: "TNG", name: "Thái Nguyên", lat: 21.5942, lng: 105.8482 },
  { code: "TH", name: "Thanh Hóa", lat: 19.8067, lng: 105.7852 },
  { code: "TTH", name: "Thừa Thiên Huế", lat: 16.4637, lng: 107.5909 },
  { code: "TG", name: "Tiền Giang", lat: 10.36, lng: 106.36 },
  { code: "TV", name: "Trà Vinh", lat: 9.9347, lng: 106.3453 },
  { code: "TQ", name: "Tuyên Quang", lat: 21.8233, lng: 105.218 },
  { code: "VL", name: "Vĩnh Long", lat: 10.2537, lng: 105.9722 },
  { code: "VP", name: "Vĩnh Phúc", lat: 21.3089, lng: 105.605 },
  { code: "YB", name: "Yên Bái", lat: 21.7168, lng: 104.8986 },
];

export function normalizeVi(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

export function inVietnamBounds(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= 8 &&
    lat <= 23.5 &&
    lng >= 102 &&
    lng <= 117
  );
}

export function findProvinceByName(name?: string | null): VietnamProvince | undefined {
  if (!name) return undefined;
  const target = normalizeVi(name);
  if (!target) return undefined;
  return VIETNAM_PROVINCES.find((p) => normalizeVi(p.name) === target);
}

export function searchBuiltinPlaces(query: string, province?: string): VietnamPlace[] {
  const qNorm = normalizeVi(query);
  const pNorm = normalizeVi(province ?? "");
  return VIETNAM_PROVINCES.filter((p) => {
    const nameNorm = normalizeVi(p.name);
    if (pNorm && nameNorm !== pNorm) return false;
    if (!qNorm) return true;
    return nameNorm.includes(qNorm) || normalizeVi(p.code) === qNorm;
  })
    .slice(0, 6)
    .map((p) => ({
      id: `province-${p.code}`,
      label: p.name,
      province: p.name,
      lat: p.lat,
      lng: p.lng,
      source: "catalog",
    }));
}

function pushUnique(parts: string[], candidate?: string) {
  const clean = candidate?.trim();
  if (!clean) return;
  const cleanNorm = normalizeVi(clean);
  if (!cleanNorm) return;
  if (parts.some((p) => normalizeVi(p) === cleanNorm)) return;
  parts.push(clean);
}

export function formatVietnamAddress(
  address: Record<string, string | undefined> | undefined,
  fallbackDisplayName: string
): { label: string; province: string } {
  const locality =
    address?.village ||
    address?.hamlet ||
    address?.town ||
    address?.suburb ||
    address?.quarter ||
    address?.neighbourhood ||
    address?.city_district;
  const district = address?.county || address?.district || address?.town || address?.city;
  const province =
    address?.state ||
    address?.province ||
    (address?.city && normalizeVi(address.city) !== normalizeVi(district ?? "") ? address.city : undefined) ||
    address?.city ||
    "";

  const parts: string[] = [];
  pushUnique(parts, locality);
  pushUnique(parts, district);
  pushUnique(parts, province);

  if (parts.length === 0) {
    const trimmed = fallbackDisplayName
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s && normalizeVi(s) !== "viet nam" && normalizeVi(s) !== "vietnam" && !/^\d{5,6}$/.test(s))
      .slice(0, 3);
    return {
      label: trimmed.join(", ") || fallbackDisplayName.trim(),
      province: trimmed.at(-1) ?? "",
    };
  }

  return {
    label: parts.join(", "),
    province: province.trim() || parts.at(-1) || "",
  };
}
