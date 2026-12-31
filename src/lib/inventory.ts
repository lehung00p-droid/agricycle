import { resolveRegionWithStatus, type RegionResolutionStatus } from "@/lib/vietnam-places";

export type WeightPrecision = "exact" | "estimated" | "unknown";

export interface SupplyListingInput {
  id?: string;
  region?: string | null;
  province_code?: string | null;
  region_resolution_status?: RegionResolutionStatus | string | null;
  stock: number;
  unit: string;
  unit_weight_kg_override?: number | null;
  categories?: { weight_per_unit_kg?: Record<string, number> | null } | null;
}

export interface UnitFactorInfo {
  kgPerUnit: number | null;
  source: "exact_kg" | "lot_declared" | "category_default" | "unconvertible";
  precision: WeightPrecision;
}

/**
 * Resolves the kg conversion factor for a listing unit WITHOUT fabricating weights.
 * `m³`, `cuộn`, or unknown units without an explicit factor return `kgPerUnit: null`.
 */
export function resolveUnitKgFactor(
  unit: string,
  categoryWeights?: Record<string, number> | null,
  overrideKg?: number | null
): UnitFactorInfo {
  if (unit === "kg") return { kgPerUnit: 1, source: "exact_kg", precision: "exact" };
  if (unit === "tấn") return { kgPerUnit: 1000, source: "exact_kg", precision: "exact" };
  if (overrideKg != null && Number.isFinite(Number(overrideKg)) && Number(overrideKg) > 0) {
    return { kgPerUnit: Number(overrideKg), source: "lot_declared", precision: "estimated" };
  }
  const catFactor = Number(categoryWeights?.[unit]);
  if (Number.isFinite(catFactor) && catFactor > 0) {
    return { kgPerUnit: catFactor, source: "category_default", precision: "estimated" };
  }
  return { kgPerUnit: null, source: "unconvertible", precision: "unknown" };
}

export interface RegionalSupplyRow {
  key: string;
  label: string;
  provinceCode: string | null;
  resolutionStatus: RegionResolutionStatus;
  listingCount: number;
  convertibleKg: number;
  convertibleTons: number;
  /** Stock grouped strictly per original unit — NEVER sums heterogeneous units together. */
  byUnit: Record<string, number>;
  /** Pending/confirmed reserved stock per original unit (if provided). */
  committedByUnit: Record<string, number>;
  /** Available stock (physical stock - committed) per original unit. */
  availableByUnit: Record<string, number>;
  unconvertibleCount: number;
  unconvertibleUnits: string[];
}

export interface RegionalSupplySummary {
  rows: RegionalSupplyRow[];
  totalListings: number;
  totalConvertibleKg: number;
  totalUnconvertibleListings: number;
  ambiguousRegionListings: number;
  unmappedRegionListings: number;
}

export function aggregateRegionalSupply(
  listings: SupplyListingInput[],
  committedByListingId: Record<string, number> = {}
): RegionalSupplySummary {
  const map = new Map<string, RegionalSupplyRow>();
  let totalConvertibleKg = 0;
  let totalUnconvertibleListings = 0;
  let ambiguousRegionListings = 0;
  let unmappedRegionListings = 0;

  for (const item of listings) {
    const resolved = resolveRegionWithStatus(item.region);
    const provCode = item.province_code || resolved.code;
    const rawStatus = (item.region_resolution_status as RegionResolutionStatus | undefined) || resolved.status;
    const label = provCode && resolved.canonicalName
      ? resolved.canonicalName
      : (item.region?.trim() || "Chưa rõ khu vực");
    const status: RegionResolutionStatus = provCode
      ? (rawStatus === "manual_confirmed" || rawStatus === "mapped_from_former" ? rawStatus : "canonical")
      : (resolved.status === "ambiguous" ? "ambiguous" : "unmapped");

    if (status === "ambiguous") ambiguousRegionListings += 1;
    else if (status === "unmapped") unmappedRegionListings += 1;

    const key = provCode ? `code:${provCode}` : `raw:${label.toLowerCase()}`;
    const existing = map.get(key) ?? {
      key,
      label,
      provinceCode: provCode ?? null,
      resolutionStatus: status,
      listingCount: 0,
      convertibleKg: 0,
      convertibleTons: 0,
      byUnit: {},
      committedByUnit: {},
      availableByUnit: {},
      unconvertibleCount: 0,
      unconvertibleUnits: [],
    };

    const physical = Math.max(0, Number(item.stock ?? 0));
    const committed = item.id ? Math.max(0, Number(committedByListingId[item.id] ?? 0)) : 0;
    const available = Math.max(0, physical - committed);
    const unit = item.unit || "đơn vị";

    existing.listingCount += 1;
    existing.byUnit[unit] = (existing.byUnit[unit] ?? 0) + physical;
    if (committed > 0) {
      existing.committedByUnit[unit] = (existing.committedByUnit[unit] ?? 0) + committed;
    }
    existing.availableByUnit[unit] = (existing.availableByUnit[unit] ?? 0) + available;

    const factor = resolveUnitKgFactor(unit, item.categories?.weight_per_unit_kg, item.unit_weight_kg_override);
    if (factor.kgPerUnit != null) {
      const kg = Math.round(physical * factor.kgPerUnit * 100) / 100;
      existing.convertibleKg = Math.round((existing.convertibleKg + kg) * 100) / 100;
      existing.convertibleTons = Math.round((existing.convertibleKg / 1000) * 1000) / 1000;
      totalConvertibleKg = Math.round((totalConvertibleKg + kg) * 100) / 100;
    } else {
      existing.unconvertibleCount += 1;
      totalUnconvertibleListings += 1;
      if (!existing.unconvertibleUnits.includes(unit)) {
        existing.unconvertibleUnits.push(unit);
      }
    }

    map.set(key, existing);
  }

  const rows = [...map.values()].sort(
    (a, b) => b.convertibleKg - a.convertibleKg || b.listingCount - a.listingCount
  );
  return {
    rows,
    totalListings: listings.length,
    totalConvertibleKg,
    totalUnconvertibleListings,
    ambiguousRegionListings,
    unmappedRegionListings,
  };
}
