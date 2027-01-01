export interface ComparableListing {
  id: string;
  price: number;
  unit: string;
  unit_weight_kg_override?: number | null;
  category_weight_per_unit_kg?: number | null;
  moisture_pct?: number | null;
  impurity_pct?: number | null;
  quality_grade?: string | null;
  min_order_qty?: number | null;
}

/**
 * Computes VND/kg using exact unit (`kg`/`tấn`), lot-declared override, or category default.
 * Returns null if no conversion factor exists (never fabricates a weight).
 */
export function normalizedPricePerKg(item: ComparableListing): number | null {
  const unit = item.unit.trim().toLowerCase();
  let kgPerUnit: number | null = null;
  if (unit === "kg") kgPerUnit = 1;
  else if (unit === "tấn") kgPerUnit = 1000;
  else if (item.unit_weight_kg_override && item.unit_weight_kg_override > 0) kgPerUnit = Number(item.unit_weight_kg_override);
  else if (item.category_weight_per_unit_kg && item.category_weight_per_unit_kg > 0) kgPerUnit = Number(item.category_weight_per_unit_kg);

  if (!kgPerUnit || !Number.isFinite(kgPerUnit) || kgPerUnit <= 0) return null;
  return Math.round(Number(item.price) / kgPerUnit);
}

/** Sorts listings by VND/kg ascending or descending; unconvertible items always sort last. */
export function sortListingsByNormalizedPrice<T extends ComparableListing>(items: T[], dir: "asc" | "desc"): T[] {
  return [...items].sort((a, b) => {
    const pa = normalizedPricePerKg(a);
    const pb = normalizedPricePerKg(b);
    if (pa === null && pb === null) return 0;
    if (pa === null) return 1;
    if (pb === null) return -1;
    return dir === "asc" ? pa - pb : pb - pa;
  });
}

/**
 * Distinguishes undeclared (`null` / `undefined`) quality specs from explicit `0`.
 * By default, filtering by `maxMoisture` excludes undeclared rows unless `includeUnknown` is true.
 */
export function matchesQualityFilter(
  item: ComparableListing,
  filter: { maxMoisture?: number; maxImpurity?: number; grade?: string; includeUnknown?: boolean }
): boolean {
  if (filter.maxMoisture !== undefined) {
    if (item.moisture_pct === null || item.moisture_pct === undefined) {
      if (!filter.includeUnknown) return false;
    } else if (Number(item.moisture_pct) > filter.maxMoisture) {
      return false;
    }
  }
  if (filter.maxImpurity !== undefined) {
    if (item.impurity_pct === null || item.impurity_pct === undefined) {
      if (!filter.includeUnknown) return false;
    } else if (Number(item.impurity_pct) > filter.maxImpurity) {
      return false;
    }
  }
  if (filter.grade && item.quality_grade !== filter.grade) return false;
  return true;
}
