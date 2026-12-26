export interface CarbonMethodology {
  version_code: string;
  title: string;
  source_reference: string;
  assumptions: string;
  is_verified_standard: boolean;
  effective_from: string;
}

export interface CarbonMonthlyPoint {
  month: string;
  co2e_kg: number;
  mass_kg: number;
  items: number;
}

export interface CarbonCategoryRow {
  category_name: string;
  factor_kg_per_kg: number;
  mass_kg: number;
  co2e_kg: number;
}

export interface CarbonAnalyticsPayload {
  scope: "platform" | "me" | "organization";
  months: number;
  period_start: string;
  period_end: string;
  summary: {
    total_co2e_kg: number;
    recovered_mass_kg: number;
    completed_items: number;
    active_batches: number;
  };
  monthly_series: CarbonMonthlyPoint[];
  by_category: CarbonCategoryRow[];
  methodology: CarbonMethodology | null;
}

/**
 * RFC-4180 CSV escaping with spreadsheet formula-injection neutralization
 * (prefixes leading =, +, -, @, tab, CR with a single quote).
 */
export function csvCell(value: string | number | boolean | null | undefined): string {
  const raw = value == null ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildEsgJsonReport(analytics: CarbonAnalyticsPayload, exportedAt = new Date().toISOString()) {
  return {
    schema: "agricycle.esg.carbon.v1",
    exported_at: exportedAt,
    verified_carbon_credit: false,
    disclaimer:
      "Internal reference estimate based on AgriCycle methodology baseline. Not a certified carbon credit or third-party assured GHG inventory.",
    ...analytics,
  };
}

export function buildEsgCsvReport(analytics: CarbonAnalyticsPayload, exportedAt = new Date().toISOString()): string {
  const lines: string[] = [
    ["section", "label", "period_or_factor", "mass_kg", "co2e_kg", "items", "notes"].map(csvCell).join(","),
    [
      "meta",
      "schema",
      "agricycle.esg.carbon.v1",
      "",
      "",
      "",
      `exported_at=${exportedAt};verified_carbon_credit=false`,
    ].map(csvCell).join(","),
    [
      "meta",
      "methodology",
      analytics.methodology?.version_code ?? "unknown",
      "",
      "",
      "",
      analytics.methodology?.title ?? "Unverified internal reference",
    ].map(csvCell).join(","),
    [
      "summary",
      analytics.scope,
      `${analytics.period_start}..${analytics.period_end}`,
      Number(analytics.summary.recovered_mass_kg),
      Number(analytics.summary.total_co2e_kg),
      Number(analytics.summary.completed_items),
      `active_batches=${analytics.summary.active_batches}`,
    ].map(csvCell).join(","),
  ];

  for (const m of analytics.monthly_series) {
    lines.push(
      ["monthly", m.month, m.month, Number(m.mass_kg), Number(m.co2e_kg), Number(m.items), ""].map(csvCell).join(",")
    );
  }
  for (const c of analytics.by_category) {
    lines.push(
      ["category", c.category_name, Number(c.factor_kg_per_kg), Number(c.mass_kg), Number(c.co2e_kg), "", ""].map(csvCell).join(",")
    );
  }

  return lines.join("\r\n") + "\r\n";
}
