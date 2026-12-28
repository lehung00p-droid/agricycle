export interface PriceBoardCategoryRow {
  category_id: string | null;
  category_name: string;
  ask_samples: number;
  ask_min: number | null;
  ask_median: number | null;
  ask_max: number | null;
  ask_sufficient: boolean;
  tx_samples: number;
  tx_min: number | null;
  tx_median: number | null;
  tx_max: number | null;
  tx_sufficient: boolean;
}

export interface PriceBoardRegionRow {
  region: string;
  ask_samples: number;
  ask_median: number | null;
  tx_samples: number;
  tx_median: number | null;
}

export interface PriceBoardTrendRow {
  month: string;
  ask_samples: number;
  ask_median: number | null;
  tx_samples: number;
  tx_median: number | null;
}

export interface MarketPriceBoardPayload {
  updated_at: string;
  months: number;
  data_source: string;
  by_category: PriceBoardCategoryRow[];
  by_region: PriceBoardRegionRow[];
  monthly_trend: PriceBoardTrendRow[];
}

export function summarizePriceSpread(values: number[]): {
  sufficient: boolean;
  samples: number;
  min: number | null;
  median: number | null;
  max: number | null;
} {
  const clean = values.filter((v) => Number.isFinite(v) && v > 0).sort((a, b) => a - b);
  if (clean.length < 2) {
    return { sufficient: false, samples: clean.length, min: null, median: null, max: null };
  }
  const mid = Math.floor(clean.length / 2);
  const median =
    clean.length % 2 === 1
      ? Math.round(clean[mid])
      : Math.round((clean[mid - 1] + clean[mid]) / 2);
  return {
    sufficient: true,
    samples: clean.length,
    min: Math.round(clean[0]),
    median,
    max: Math.round(clean[clean.length - 1]),
  };
}
