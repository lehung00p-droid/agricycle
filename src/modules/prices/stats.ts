export type PriceSampleScope = "ask" | "tx" | "contract";

export interface PriceSample {
  priceVndPerKg: number;
  scope: PriceSampleScope;
  categorySlug: string;
  region?: string | null;
  recordedAt: string; // ISO timestamp
}

export interface PriceStatsSummary {
  scope: PriceSampleScope;
  categorySlug: string;
  sampleCount: number;
  excludedOutliersCount: number;
  sufficient: boolean;
  min: number | null;
  p25: number | null;
  median: number | null;
  p75: number | null;
  max: number | null;
  freshnessLatestAt: string | null;
  note: string | null;
}

export interface ComputePriceStatsOptions {
  scope: PriceSampleScope;
  categorySlug: string;
  region?: string | null;
  periodStart?: string | null;
  periodEnd?: string | null;
  minSamples?: number;
  applyIqrOutlierPolicy?: boolean;
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  const next = sorted[base + 1];
  if (next !== undefined) {
    return Math.round(sorted[base] + rest * (next - sorted[base]));
  }
  return Math.round(sorted[base]);
}

/**
 * Reproducible market price statistics separated strictly by scope (ask / tx / contract).
 * Marks groups below minSamples (default 2) as insufficient instead of fabricating statistics.
 */
export function computeMarketPriceStats(
  samples: PriceSample[],
  options: ComputePriceStatsOptions
): PriceStatsSummary {
  const minSamples = options.minSamples ?? 2;
  const startMs = options.periodStart ? Date.parse(options.periodStart) : null;
  const endMs = options.periodEnd ? Date.parse(options.periodEnd) : null;

  const filtered = samples.filter((s) => {
    if (s.scope !== options.scope) return false;
    if (s.categorySlug !== options.categorySlug) return false;
    if (options.region && s.region && s.region !== options.region) return false;
    if (!Number.isFinite(s.priceVndPerKg) || s.priceVndPerKg <= 0) return false;
    const ts = Date.parse(s.recordedAt);
    if (Number.isNaN(ts)) return false;
    if (startMs !== null && ts < startMs) return false;
    if (endMs !== null && ts > endMs) return false;
    return true;
  });

  if (filtered.length === 0) {
    return {
      scope: options.scope,
      categorySlug: options.categorySlug,
      sampleCount: 0,
      excludedOutliersCount: 0,
      sufficient: false,
      min: null,
      p25: null,
      median: null,
      p75: null,
      max: null,
      freshnessLatestAt: null,
      note: "Chưa có mẫu trong kỳ thống kê.",
    };
  }

  let values = filtered.map((s) => s.priceVndPerKg).sort((a, b) => a - b);
  let excludedOutliersCount = 0;

  if (options.applyIqrOutlierPolicy && values.length >= 4) {
    const q1 = quantile(values, 0.25);
    const q3 = quantile(values, 0.75);
    const iqr = q3 - q1;
    const low = q1 - 1.5 * iqr;
    const high = q3 + 1.5 * iqr;
    const kept = values.filter((v) => v >= low && v <= high);
    if (kept.length >= minSamples) {
      excludedOutliersCount = values.length - kept.length;
      values = kept;
    }
  }

  const latest = filtered
    .map((s) => s.recordedAt)
    .sort()
    .at(-1) ?? null;

  if (values.length < minSamples) {
    return {
      scope: options.scope,
      categorySlug: options.categorySlug,
      sampleCount: values.length,
      excludedOutliersCount,
      sufficient: false,
      min: null,
      p25: null,
      median: null,
      p75: null,
      max: null,
      freshnessLatestAt: latest,
      note: `Chưa đủ mẫu (${values.length}/${minSamples}) để công bố trung vị.`,
    };
  }

  return {
    scope: options.scope,
    categorySlug: options.categorySlug,
    sampleCount: values.length,
    excludedOutliersCount,
    sufficient: true,
    min: values[0],
    p25: quantile(values, 0.25),
    median: quantile(values, 0.5),
    p75: quantile(values, 0.75),
    max: values[values.length - 1],
    freshnessLatestAt: latest,
    note: null,
  };
}
