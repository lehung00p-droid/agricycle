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
  type: "city" | "province";
  lat: number;
  lng: number;
  /** Former provincial names (pre-July 2025 merger) & short aliases for lookup normalization. */
  formerNames?: string[];
}

/**
 * Official 34 provincial-level administrative units of Vietnam following
 * National Assembly Resolution 202/2025/QH15 (6 centrally governed cities + 28 provinces).
 */
export const VIETNAM_PROVINCES: VietnamProvince[] = [
  // 6 Thành phố trực thuộc Trung ương
  { code: "HN", name: "TP. Hà Nội", type: "city", lat: 21.0285, lng: 105.8542, formerNames: ["Hà Nội"] },
  { code: "HCM", name: "TP. Hồ Chí Minh", type: "city", lat: 10.7769, lng: 106.7009, formerNames: ["Hồ Chí Minh", "Bình Dương", "Bà Rịa - Vũng Tàu", "Bà Rịa–Vũng Tàu"] },
  { code: "HP", name: "TP. Hải Phòng", type: "city", lat: 20.8449, lng: 106.6881, formerNames: ["Hải Phòng", "Hải Dương"] },
  { code: "HUE", name: "TP. Huế", type: "city", lat: 16.4637, lng: 107.5909, formerNames: ["Huế", "Thừa Thiên Huế", "Thừa Thiên - Huế"] },
  { code: "DN", name: "TP. Đà Nẵng", type: "city", lat: 16.0544, lng: 108.2022, formerNames: ["Đà Nẵng", "Quảng Nam"] },
  { code: "CT", name: "TP. Cần Thơ", type: "city", lat: 10.0452, lng: 105.7469, formerNames: ["Cần Thơ", "Sóc Trăng", "Hậu Giang"] },
  // 28 Tỉnh (xếp theo bảng chữ cái tiếng Việt)
  { code: "AG", name: "An Giang", type: "province", lat: 10.5216, lng: 105.1259, formerNames: ["Kiên Giang"] },
  { code: "BN", name: "Bắc Ninh", type: "province", lat: 21.1861, lng: 106.0763, formerNames: ["Bắc Giang"] },
  { code: "CM", name: "Cà Mau", type: "province", lat: 9.1769, lng: 105.1524, formerNames: ["Bạc Liêu"] },
  { code: "CB", name: "Cao Bằng", type: "province", lat: 22.6657, lng: 106.2579 },
  { code: "DL", name: "Đắk Lắk", type: "province", lat: 12.6667, lng: 108.05, formerNames: ["Phú Yên"] },
  { code: "DB", name: "Điện Biên", type: "province", lat: 21.386, lng: 103.023 },
  { code: "DNA", name: "Đồng Nai", type: "province", lat: 10.9574, lng: 106.8427, formerNames: ["Bình Phước"] },
  { code: "DT", name: "Đồng Tháp", type: "province", lat: 10.4602, lng: 105.632, formerNames: ["Tiền Giang"] },
  { code: "GL", name: "Gia Lai", type: "province", lat: 13.9833, lng: 108.0, formerNames: ["Bình Định"] },
  { code: "HT", name: "Hà Tĩnh", type: "province", lat: 18.3428, lng: 105.9057 },
  { code: "HY", name: "Hưng Yên", type: "province", lat: 20.6464, lng: 106.0511, formerNames: ["Thái Bình"] },
  { code: "KH", name: "Khánh Hòa", type: "province", lat: 12.2388, lng: 109.1967, formerNames: ["Ninh Thuận"] },
  { code: "LCH", name: "Lai Châu", type: "province", lat: 22.3964, lng: 103.4582 },
  { code: "LD", name: "Lâm Đồng", type: "province", lat: 11.9404, lng: 108.4583, formerNames: ["Đắk Nông", "Bình Thuận"] },
  { code: "LS", name: "Lạng Sơn", type: "province", lat: 21.8537, lng: 106.7615 },
  { code: "LC", name: "Lào Cai", type: "province", lat: 22.4856, lng: 103.9707, formerNames: ["Yên Bái"] },
  { code: "NA", name: "Nghệ An", type: "province", lat: 18.6796, lng: 105.6813 },
  { code: "NB", name: "Ninh Bình", type: "province", lat: 20.2506, lng: 105.9745, formerNames: ["Hà Nam", "Nam Định"] },
  { code: "PT", name: "Phú Thọ", type: "province", lat: 21.3228, lng: 105.402, formerNames: ["Vĩnh Phúc", "Hòa Bình"] },
  { code: "QNG", name: "Quảng Ngãi", type: "province", lat: 15.1214, lng: 108.8044, formerNames: ["Kon Tum"] },
  { code: "QN", name: "Quảng Ninh", type: "province", lat: 20.9505, lng: 107.0734 },
  { code: "QT", name: "Quảng Trị", type: "province", lat: 16.8163, lng: 107.1003, formerNames: ["Quảng Bình"] },
  { code: "SL", name: "Sơn La", type: "province", lat: 21.3256, lng: 103.9188 },
  { code: "TN", name: "Tây Ninh", type: "province", lat: 11.31, lng: 106.0983, formerNames: ["Long An"] },
  { code: "TNG", name: "Thái Nguyên", type: "province", lat: 21.5942, lng: 105.8482, formerNames: ["Bắc Kạn"] },
  { code: "TH", name: "Thanh Hóa", type: "province", lat: 19.8067, lng: 105.7852 },
  { code: "TQ", name: "Tuyên Quang", type: "province", lat: 21.8233, lng: 105.218, formerNames: ["Hà Giang"] },
  { code: "VL", name: "Vĩnh Long", type: "province", lat: 10.2537, lng: 105.9722, formerNames: ["Bến Tre", "Trà Vinh"] },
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

function stripAdminPrefix(value: string): string {
  return normalizeVi(value)
    .replace(/^(thanh pho|tp\.?|tinh)\s+/i, "")
    .replace(/\s+(province|city)$/i, "")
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
  const target = stripAdminPrefix(name);
  if (!target) return undefined;
  return VIETNAM_PROVINCES.find(
    (p) =>
      stripAdminPrefix(p.name) === target ||
      (p.formerNames ?? []).some((f) => stripAdminPrefix(f) === target)
  );
}

/** Maps any current or pre-2025 former province name into the official 34-unit name. */
export function resolveOfficialProvinceName(raw?: string | null): string {
  const clean = raw?.trim() ?? "";
  if (!clean) return "";
  const match = findProvinceByName(clean);
  return match ? match.name : clean;
}

export type RegionResolutionStatus =
  | "canonical"
  | "mapped_from_former"
  | "ambiguous"
  | "unmapped"
  | "manual_confirmed";

export interface RegionResolutionResult {
  code: string | null;
  canonicalName: string | null;
  status: RegionResolutionStatus;
  original: string;
}

const AMBIGUOUS_REGION_TERMS = new Set([
  "tay nguyen",
  "mien tay",
  "dong bang song cuu long",
  "dbscl",
  "mekong",
  "mekong delta",
  "mien bac",
  "mien trung",
  "mien nam",
  "dong nam bo",
  "bac bo",
  "trung bo",
  "nam bo",
  "tay bac",
  "dong bac",
  "bac trung bo",
  "nam trung bo",
  "viet nam",
  "vietnam",
]);

/**
 * Resolves a free-text Vietnamese locality into an official 34-unit code without
 * ever forcing ambiguous macro-regions (e.g. "Tây Nguyên") into a single province.
 */
export function resolveRegionWithStatus(raw?: string | null): RegionResolutionResult {
  const original = raw?.trim() ?? "";
  if (!original) return { code: null, canonicalName: null, status: "unmapped", original };

  const clean = stripAdminPrefix(original);
  if (AMBIGUOUS_REGION_TERMS.has(clean)) {
    return { code: null, canonicalName: null, status: "ambiguous", original };
  }

  const checkCandidate = (candidate: string): RegionResolutionResult | null => {
    const norm = stripAdminPrefix(candidate);
    if (!norm) return null;
    for (const p of VIETNAM_PROVINCES) {
      if (stripAdminPrefix(p.name) === norm) {
        return { code: p.code, canonicalName: p.name, status: "canonical", original };
      }
      if ((p.formerNames ?? []).some((f) => stripAdminPrefix(f) === norm)) {
        return { code: p.code, canonicalName: p.name, status: "mapped_from_former", original };
      }
    }
    return null;
  };

  const direct = checkCandidate(original);
  if (direct) return direct;

  if (original.includes(",")) {
    const parts = original.split(",").map((s) => s.trim()).filter(Boolean);
    for (let i = parts.length - 1; i >= 0; i--) {
      const hit = checkCandidate(parts[i]);
      if (hit) return hit;
    }
  }

  return { code: null, canonicalName: null, status: "unmapped", original };
}

/** Expands a search term to include canonical + former province names (accent-insensitive). */
export function expandRegionSearchTerms(raw?: string | null): {
  provinceCode: string | null;
  terms: string[];
} {
  const clean = raw?.trim() ?? "";
  if (!clean) return { provinceCode: null, terms: [] };
  const resolved = resolveRegionWithStatus(clean);
  if (!resolved.code) {
    return { provinceCode: null, terms: [normalizeVi(clean)] };
  }
  const prov = VIETNAM_PROVINCES.find((p) => p.code === resolved.code);
  const set = new Set<string>([normalizeVi(clean)]);
  if (prov) {
    set.add(normalizeVi(prov.name.replace(/^TP\.\s*/i, "")));
    for (const former of prov.formerNames ?? []) {
      set.add(normalizeVi(former));
    }
  }
  return { provinceCode: resolved.code, terms: [...set].filter(Boolean) };
}

export function searchBuiltinPlaces(query: string, province?: string): VietnamPlace[] {
  const qNorm = stripAdminPrefix(query);
  const selectedProvince = findProvinceByName(province);

  return VIETNAM_PROVINCES.filter((p) => {
    if (selectedProvince && p.code !== selectedProvince.code) return false;
    if (!qNorm) return true;
    return (
      stripAdminPrefix(p.name).includes(qNorm) ||
      normalizeVi(p.code) === qNorm ||
      (p.formerNames ?? []).some((f) => stripAdminPrefix(f).includes(qNorm))
    );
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
  const cleanNorm = stripAdminPrefix(clean);
  if (!cleanNorm) return;
  if (parts.some((p) => stripAdminPrefix(p) === cleanNorm)) return;
  parts.push(clean);
}

/**
 * Formats Nominatim address fields into the 2-tier post-2025 Vietnam structure
 * (Xã / Phường / Đặc khu, Tỉnh / Thành phố) while normalizing former province tags
 * into the official 34-unit names.
 */
export function formatVietnamAddress(
  address: Record<string, string | undefined> | undefined,
  fallbackDisplayName: string
): { label: string; province: string } {
  const rawProvince =
    address?.state ||
    address?.province ||
    address?.city ||
    "";
  const officialProvince = resolveOfficialProvinceName(rawProvince);

  const locality =
    address?.village ||
    address?.hamlet ||
    address?.quarter ||
    address?.suburb ||
    address?.town ||
    address?.neighbourhood ||
    address?.city_district ||
    address?.county ||
    address?.district;

  const parts: string[] = [];
  pushUnique(parts, locality);
  if (
    address?.town &&
    locality !== address.town &&
    stripAdminPrefix(address.town) !== stripAdminPrefix(officialProvince)
  ) {
    pushUnique(parts, address.town);
  }
  pushUnique(parts, officialProvince);

  if (parts.length === 0) {
    const trimmed = fallbackDisplayName
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s && normalizeVi(s) !== "viet nam" && normalizeVi(s) !== "vietnam" && !/^\d{5,6}$/.test(s))
      .slice(0, 3);
    const resolvedLast = resolveOfficialProvinceName(trimmed.at(-1));
    if (trimmed.length > 0 && resolvedLast) {
      trimmed[trimmed.length - 1] = resolvedLast;
    }
    return {
      label: trimmed.join(", ") || fallbackDisplayName.trim(),
      province: resolvedLast || "",
    };
  }

  return {
    label: parts.join(", "),
    province: officialProvince || parts.at(-1) || "",
  };
}
