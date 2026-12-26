import { describe, expect, it } from "vitest";
import { buildEsgCsvReport, buildEsgJsonReport, csvCell, type CarbonAnalyticsPayload } from "@/modules/carbon/report";

const SAMPLE: CarbonAnalyticsPayload = {
  scope: "platform",
  months: 12,
  period_start: "2026-01-01",
  period_end: "2026-12-26",
  summary: { total_co2e_kg: 120.5, recovered_mass_kg: 500, completed_items: 4, active_batches: 2 },
  monthly_series: [{ month: "2026-12", co2e_kg: 120.5, mass_kg: 500, items: 4 }],
  by_category: [{ category_name: "=SUM(A1:A2)", factor_kg_per_kg: 0.24, mass_kg: 500, co2e_kg: 120.5 }],
  methodology: {
    version_code: "AGC-CO2E-2026.1",
    title: "Baseline",
    source_reference: "Ref",
    assumptions: "Estimate only",
    is_verified_standard: false,
    effective_from: "2026-12-26",
  },
};

describe("ESG report builder", () => {
  it("neutralizes spreadsheet formula injection in CSV cells", () => {
    expect(csvCell("=CMD|' /C calc'!A0")).toBe('"\'=CMD|\' /C calc\'!A0"');
    expect(csvCell("+123")).toBe('"\'+123"');
    expect(csvCell("-5")).toBe('"\'-5"');
    expect(csvCell("@risk")).toBe('"\'@risk"');
    expect(csvCell('Plain "text"')).toBe('"Plain ""text"""');
  });

  it("includes unverified carbon credit disclaimer in both CSV and JSON exports", () => {
    const json = buildEsgJsonReport(SAMPLE, "2026-12-26T00:00:00Z");
    expect(json.verified_carbon_credit).toBe(false);
    expect(json.schema).toBe("agricycle.esg.carbon.v1");
    expect(json.disclaimer).toMatch(/Not a certified carbon credit/i);

    const csv = buildEsgCsvReport(SAMPLE, "2026-12-26T00:00:00Z");
    expect(csv).toContain("verified_carbon_credit=false");
    expect(csv).toContain("AGC-CO2E-2026.1");
    expect(csv).toContain('"\'=SUM(A1:A2)"');
  });
});
