import { describe, expect, it } from "vitest";
import {
  calculateBuyerEconomics,
  calculateFarmerEconomics,
} from "@/modules/economics/calculator";
import {
  buildEsgCsvReport,
  buildEsgExcelXmlReport,
  buildEsgJsonReport,
  computeCarbonAccounting,
  type CarbonAnalyticsPayload,
} from "@/modules/carbon/report";
import { summarizePriceSpread } from "@/modules/prices/types";

const ESG_SAMPLE: CarbonAnalyticsPayload = {
  scope: "platform",
  months: 12,
  period_start: "2026-01-01",
  period_end: "2026-12-29",
  summary: {
    total_co2e_kg: 120.5,
    gross_co2e_kg: 120.5,
    recovered_mass_kg: 500,
    eligible_mass_kg: 500,
    completed_items: 4,
    active_batches: 2,
    transport_emissions_kg: 12.5,
    transport_covered_items: 2,
    processing_emissions_kg: 3,
    adjustment_co2e_kg: -5,
    net_co2e_kg: 100,
    evidence_items_count: 3,
  },
  monthly_series: [{ month: "2026-12", co2e_kg: 120.5, mass_kg: 500, items: 4 }],
  by_category: [{ category_name: "=SUM(A1:A2)", factor_kg_per_kg: 0.24, mass_kg: 500, co2e_kg: 120.5 }],
  adjustments: [
    {
      id: "adj-1",
      delta_co2e_kg: -5,
      transport_emissions_kg: 2,
      processing_emissions_kg: 3,
      reason: "Điều chỉnh cân thực nhận",
      evidence_ref: "BB-2026-01",
      created_at: "2026-12-29T00:00:00Z",
    },
  ],
  methodology: {
    version_code: "AGC-CO2E-2026.1",
    title: "Baseline",
    source_reference: "IPCC reference",
    assumptions: "Estimate only",
    is_verified_standard: false,
    effective_from: "2026-12-26",
  },
};

describe("Phase 4 — Economics & ROI calculator", () => {
  it("computes farmer revenue, costs, net profit, margin, and avoided disposal benefit", () => {
    const res = calculateFarmerEconomics({
      quantityKg: 5000,
      sellingPricePerKgVnd: 2000,
      collectionCostVnd: 1_500_000,
      transportCostVnd: 1_200_000,
      packagingHandlingCostVnd: 500_000,
      avoidedDisposalCostVnd: 800_000,
    });
    expect(res.revenueVnd).toBe(10_000_000);
    expect(res.totalCostVnd).toBe(3_200_000);
    expect(res.netProfitVnd).toBe(6_800_000);
    expect(res.profitPerKgVnd).toBe(1360);
    expect(res.marginPct).toBe(68);
    expect(res.totalBenefitWithDisposalVnd).toBe(7_600_000);
  });

  it("computes buyer procurement TCO and leaves savings null when no reference price is supplied", () => {
    const noRef = calculateBuyerEconomics({
      quantityKg: 10_000,
      materialUnitPricePerKgVnd: 1800,
      logisticsCostVnd: 2_500_000,
      handlingProcessingCostVnd: 500_000,
      referencePricePerKgVnd: null,
    });
    expect(noRef.totalProcurementCostVnd).toBe(21_000_000);
    expect(noRef.avgCostPerKgVnd).toBe(2100);
    expect(noRef.referenceTotalVnd).toBeNull();
    expect(noRef.savingsVnd).toBeNull();

    const withRef = calculateBuyerEconomics({
      quantityKg: 10_000,
      materialUnitPricePerKgVnd: 1800,
      logisticsCostVnd: 2_500_000,
      handlingProcessingCostVnd: 500_000,
      referencePricePerKgVnd: 2500,
    });
    expect(withRef.referenceTotalVnd).toBe(25_000_000);
    expect(withRef.savingsVnd).toBe(4_000_000);
    expect(withRef.savingsPct).toBe(16);
  });
});

describe("Phase 4 — Excel SpreadsheetML ESG report & price spread", () => {
  it("marks net CO2e as insufficient when transport coverage is incomplete", () => {
    const acct = computeCarbonAccounting(ESG_SAMPLE);
    expect(acct.netStatus).toBe("insufficient_transport_data");
    expect(acct.netCo2eKg).toBeNull();

    const json = buildEsgJsonReport(ESG_SAMPLE, "2026-12-29T00:00:00Z");
    expect(json.accounting_breakdown.net_status).toBe("insufficient_transport_data");
    expect(json.accounting_breakdown.net_co2e_kg).toBeNull();

    const csv = buildEsgCsvReport(ESG_SAMPLE, "2026-12-29T00:00:00Z");
    expect(csv).toContain("net_status=insufficient_transport_data");
    expect(csv).toContain("net_co2e_kg=insufficient_transport_data");

    const xml = buildEsgExcelXmlReport(ESG_SAMPLE, "2026-12-29T00:00:00Z");
    expect(xml).toContain('ss:Name="Tong_quan"');
    expect(xml).toContain('ss:Name="Theo_danh_muc"');
    expect(xml).toContain('ss:Name="Chuoi_12_thang"');
    expect(xml).toContain('ss:Name="Phuong_phap_va_dieu_chinh"');
    expect(xml).toContain("&apos;=SUM(A1:A2)");
    expect(xml).toContain("KHONG phai tin chi da kiem dinh");
    expect(xml).toContain("Chua du du lieu tinh phat thai rong");
    expect(xml).toContain("BB-2026-01");
  });

  it("outputs numeric net CO2e when all completed items have transport coverage", () => {
    const completeSample: CarbonAnalyticsPayload = {
      ...ESG_SAMPLE,
      summary: {
        ...ESG_SAMPLE.summary,
        transport_covered_items: 4,
      },
    };
    const acct = computeCarbonAccounting(completeSample);
    expect(acct.netStatus).toBe("complete");
    expect(acct.netCo2eKg).toBe(100);

    const xml = buildEsgExcelXmlReport(completeSample, "2026-12-29T00:00:00Z");
    expect(xml).toContain('<Data ss:Type="Number">100</Data>');
  });

  it("refuses to invent median prices when samples < 2", () => {
    expect(summarizePriceSpread([2000])).toEqual({
      sufficient: false,
      samples: 1,
      min: null,
      median: null,
      max: null,
    });
    expect(summarizePriceSpread([1500, 2000, 2600])).toEqual({
      sufficient: true,
      samples: 3,
      min: 1500,
      median: 2000,
      max: 2600,
    });
  });
});
