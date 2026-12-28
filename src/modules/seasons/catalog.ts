import { unitWeightKg } from "@/lib/carbon";
import { normalizeVi, resolveOfficialProvinceName } from "@/lib/vietnam-places";

export type SeasonDataStatus = "declared" | "projected" | "confirmed";

export interface SeasonalListingRow {
  id: string;
  title: string;
  region: string | null;
  categoryId: string | null;
  categoryName: string | null;
  stock: number;
  unit: string;
  weightPerUnitKg: Record<string, number> | null;
  harvestWindow: string | null;
  verifiedOrg: boolean;
  areaLat: number | null;
  areaLng: number | null;
}

export interface SeasonalForecastRow {
  id: string;
  title: string;
  region: string;
  categoryId: string | null;
  categoryName: string | null;
  areaLat: number | null;
  areaLng: number | null;
  harvestMonthStart: number;
  harvestMonthEnd: number;
  seasonLabel: string | null;
  projectedKg: number;
  dataStatus: SeasonDataStatus;
  notes: string | null;
}

export interface RegionalSeasonSummary {
  region: string;
  currentAvailableKg: number;
  projectedKg: number;
  confirmedProjectedKg: number;
  listingCount: number;
  forecastCount: number;
  statuses: SeasonDataStatus[];
}

const ALL_MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

/**
 * Parses Vietnamese crop season labels or month ranges into month numbers (1..12).
 */
export function parseHarvestWindowMonths(text?: string | null): number[] {
  if (!text || !text.trim()) return [];
  const norm = normalizeVi(text);
  const months = new Set<number>();

  if (norm.includes("quanh nam")) return [...ALL_MONTHS];
  if (norm.includes("dong xuan")) [2, 3, 4].forEach((m) => months.add(m));
  if (norm.includes("he thu")) [6, 7, 8].forEach((m) => months.add(m));
  if (norm.includes("thu dong")) [9, 10, 11].forEach((m) => months.add(m));
  if (norm.includes("vu mua")) [10, 11, 12].forEach((m) => months.add(m));

  const rangeRx = /(?:thang|t)\s*(\d{1,2})\s*(?:-|–|—|den|toi)\s*(?:thang|t)?\s*(\d{1,2})/g;
  let m: RegExpExecArray | null;
  while ((m = rangeRx.exec(norm)) !== null) {
    const start = Number(m[1]);
    const end = Number(m[2]);
    if (start >= 1 && start <= 12 && end >= 1 && end <= 12) {
      if (start <= end) {
        for (let k = start; k <= end; k++) months.add(k);
      } else {
        // Wrap-around range like "T11 - T1"
        for (let k = start; k <= 12; k++) months.add(k);
        for (let k = 1; k <= end; k++) months.add(k);
      }
    }
  }

  if (months.size === 0) {
    const singleRx = /(?:thang|t)\s*(\d{1,2})(?!\d)/g;
    while ((m = singleRx.exec(norm)) !== null) {
      const k = Number(m[1]);
      if (k >= 1 && k <= 12) months.add(k);
    }
  }

  return [...months].sort((a, b) => a - b);
}

export function monthInRange(month: number, start: number, end: number): boolean {
  if (start <= end) return month >= start && month <= end;
  return month >= start || month <= end;
}

/**
 * Aggregates current available listing mass separately from projected seasonal forecasts.
 * Never merges projected forecasts into sellable stock.
 */
export function summarizeSeasonalSupply(
  listings: SeasonalListingRow[],
  forecasts: SeasonalForecastRow[],
  filters: { month?: number | null; categoryId?: string | null; region?: string | null; status?: SeasonDataStatus | "" }
): {
  regions: RegionalSeasonSummary[];
  totalCurrentKg: number;
  totalProjectedKg: number;
  filteredListings: (SeasonalListingRow & { dataStatus: SeasonDataStatus; massKg: number })[];
  filteredForecasts: SeasonalForecastRow[];
} {
  const regFilter = filters.region ? normalizeVi(resolveOfficialProvinceName(filters.region).replace(/^TP\.\s*/i, "")) : "";

  const matchesRegion = (r?: string | null) => {
    if (!regFilter) return true;
    const rn = normalizeVi(resolveOfficialProvinceName(r ?? "").replace(/^TP\.\s*/i, ""));
    return Boolean(rn && (rn.includes(regFilter) || regFilter.includes(rn)));
  };

  const filteredListings = listings
    .map((l) => {
      const dataStatus: SeasonDataStatus = l.verifiedOrg ? "confirmed" : "declared";
      const w = unitWeightKg(l.weightPerUnitKg, l.unit);
      const massKg = Math.round(l.stock * (w && w > 0 ? w : 1) * 100) / 100;
      return { ...l, dataStatus, massKg };
    })
    .filter((l) => {
      if (filters.categoryId && l.categoryId !== filters.categoryId) return false;
      if (!matchesRegion(l.region)) return false;
      if (filters.status && l.dataStatus !== filters.status) return false;
      if (filters.month) {
        const months = parseHarvestWindowMonths(l.harvestWindow);
        if (months.length > 0 && !months.includes(filters.month)) return false;
        if (months.length === 0) return false;
      }
      return true;
    });

  const filteredForecasts = forecasts.filter((f) => {
    if (filters.categoryId && f.categoryId !== filters.categoryId) return false;
    if (!matchesRegion(f.region)) return false;
    if (filters.status && f.dataStatus !== filters.status) return false;
    if (filters.month && !monthInRange(filters.month, f.harvestMonthStart, f.harvestMonthEnd)) return false;
    return true;
  });

  const byRegion = new Map<string, RegionalSeasonSummary>();
  const ensure = (reg: string) => {
    const key = resolveOfficialProvinceName(reg) || "Chưa rõ khu vực";
    let row = byRegion.get(key);
    if (!row) {
      row = {
        region: key,
        currentAvailableKg: 0,
        projectedKg: 0,
        confirmedProjectedKg: 0,
        listingCount: 0,
        forecastCount: 0,
        statuses: [],
      };
      byRegion.set(key, row);
    }
    return row;
  };

  for (const l of filteredListings) {
    const row = ensure(l.region ?? "");
    row.currentAvailableKg = Math.round((row.currentAvailableKg + l.massKg) * 100) / 100;
    row.listingCount += 1;
    if (!row.statuses.includes(l.dataStatus)) row.statuses.push(l.dataStatus);
  }
  for (const f of filteredForecasts) {
    const row = ensure(f.region);
    row.projectedKg = Math.round((row.projectedKg + f.projectedKg) * 100) / 100;
    if (f.dataStatus === "confirmed") {
      row.confirmedProjectedKg = Math.round((row.confirmedProjectedKg + f.projectedKg) * 100) / 100;
    }
    row.forecastCount += 1;
    if (!row.statuses.includes(f.dataStatus)) row.statuses.push(f.dataStatus);
  }

  const regions = [...byRegion.values()].sort(
    (a, b) => b.currentAvailableKg + b.projectedKg - (a.currentAvailableKg + a.projectedKg)
  );
  const totalCurrentKg = Math.round(regions.reduce((s, r) => s + r.currentAvailableKg, 0) * 100) / 100;
  const totalProjectedKg = Math.round(regions.reduce((s, r) => s + r.projectedKg, 0) * 100) / 100;

  return { regions, totalCurrentKg, totalProjectedKg, filteredListings, filteredForecasts };
}
