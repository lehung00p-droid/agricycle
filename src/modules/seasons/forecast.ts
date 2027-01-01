export interface MonthlySupplyPoint {
  month: string; // YYYY-MM
  actualKg: number;
}

export interface ForecastBacktestResult {
  status: "ready" | "insufficient_history";
  modelVersion: string;
  historyCount: number;
  trainCount: number;
  testCount: number;
  maeKg: number | null;
  coveragePct: number | null;
  forecast: {
    lowKg: number;
    midKg: number;
    highKg: number;
  } | null;
  reason: string | null;
}

/**
 * Simple seasonal baseline forecast with strict chronological train/test split (no leakage).
 * Refuses to invent forecasts when history < minHistoryMonths (default 6).
 */
export function backtestSeasonalSupply(
  series: MonthlySupplyPoint[],
  options: { minHistoryMonths?: number; testMonths?: number; modelVersion?: string } = {}
): ForecastBacktestResult {
  const minHistory = options.minHistoryMonths ?? 6;
  const testMonths = options.testMonths ?? 2;
  const modelVersion = options.modelVersion ?? "moving-avg-3m-v1";

  const sorted = [...series]
    .filter((p) => Number.isFinite(p.actualKg) && p.actualKg >= 0)
    .sort((a, b) => a.month.localeCompare(b.month));

  if (sorted.length < minHistory) {
    return {
      status: "insufficient_history",
      modelVersion,
      historyCount: sorted.length,
      trainCount: 0,
      testCount: 0,
      maeKg: null,
      coveragePct: null,
      forecast: null,
      reason: `Chưa đủ dữ liệu lịch sử (${sorted.length}/${minHistory} tháng) để backtest và dự báo.`,
    };
  }

  const splitIdx = sorted.length - testMonths;
  const train = sorted.slice(0, splitIdx);
  const test = sorted.slice(splitIdx);

  // Expanding chronological baseline: predict each test point using ONLY preceding values
  const history = train.map((p) => p.actualKg);
  const absErrors: number[] = [];
  let covered = 0;

  for (const pt of test) {
    const window = history.slice(-3);
    const pred = window.reduce((s, v) => s + v, 0) / window.length;
    const spread = Math.max(pred * 0.2, 50);
    const err = Math.abs(pt.actualKg - pred);
    absErrors.push(err);
    if (pt.actualKg >= pred - spread && pt.actualKg <= pred + spread) {
      covered += 1;
    }
    history.push(pt.actualKg);
  }

  const maeKg = Math.round((absErrors.reduce((s, e) => s + e, 0) / absErrors.length) * 100) / 100;
  const coveragePct = Math.round((covered / test.length) * 100);

  const finalWindow = sorted.slice(-3).map((p) => p.actualKg);
  const midKg = Math.round(finalWindow.reduce((s, v) => s + v, 0) / finalWindow.length);
  const band = Math.max(Math.round(maeKg * 1.5), Math.round(midKg * 0.15));

  return {
    status: "ready",
    modelVersion,
    historyCount: sorted.length,
    trainCount: train.length,
    testCount: test.length,
    maeKg,
    coveragePct,
    forecast: {
      lowKg: Math.max(0, midKg - band),
      midKg,
      highKg: midKg + band,
    },
    reason: null,
  };
}

export interface SupplyLayerItem {
  kg: number;
  dataStatus: "declared" | "projected" | "confirmed";
}

export function summarizeSupplyLayers(items: SupplyLayerItem[]): {
  declaredKg: number;
  projectedKg: number;
  confirmedKg: number;
  totalKg: number;
} {
  let declaredKg = 0;
  let projectedKg = 0;
  let confirmedKg = 0;
  for (const it of items) {
    if (!Number.isFinite(it.kg) || it.kg <= 0) continue;
    if (it.dataStatus === "declared") declaredKg += it.kg;
    else if (it.dataStatus === "projected") projectedKg += it.kg;
    else if (it.dataStatus === "confirmed") confirmedKg += it.kg;
  }
  return {
    declaredKg: Math.round(declaredKg * 100) / 100,
    projectedKg: Math.round(projectedKg * 100) / 100,
    confirmedKg: Math.round(confirmedKg * 100) / 100,
    totalKg: Math.round((declaredKg + projectedKg + confirmedKg) * 100) / 100,
  };
}
