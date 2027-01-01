import { describe, expect, it } from "vitest";
import {
  buildEsgAuditBundle,
  buildEsgCsvReport,
  computeCarbonAccounting,
  reproduceItemCarbonCalculation,
  type CarbonAnalyticsPayload,
} from "@/modules/carbon/report";

describe("Phase 6 Unit — Reproducible carbon math, missing transport & ESG audit bundle", () => {
  it("QA-06-03: computes 1000*0.2=200 gross, -30 transport -10 processing=160 net; missing distance -> null net", () => {
    const complete = reproduceItemCarbonCalculation({
      eligibleMassKg: 1000,
      factorKgPerKg: 0.2,
      factorVersion: "AGC-CO2E-2026.1",
      transportEmissionsKg: 30,
      processingEmissionsKg: 10,
      hasTransportEvidence: true,
    });
    expect(complete.grossCo2eKg).toBe(200);
    expect(complete.netCo2eKg).toBe(160);
    expect(complete.netStatus).toBe("complete");
    expect(complete.verifiedCarbonCredit).toBe(false);
    expect(complete.isoAssured).toBe(false);

    const missing = reproduceItemCarbonCalculation({
      eligibleMassKg: 1000,
      factorKgPerKg: 0.2,
      factorVersion: "AGC-CO2E-2026.1",
      transportEmissionsKg: null,
      processingEmissionsKg: 10,
      hasTransportEvidence: false,
    });
    expect(missing.grossCo2eKg).toBe(200);
    expect(missing.netCo2eKg).toBeNull();
    expect(missing.netStatus).toBe("insufficient_transport_data");
  });

  it("QA-06-05 & QA-06-07: preserves live 382.5 kg gross / 0 of 4 transport -> net null, neutralizes CSV formulas & exports audit bundle", () => {
    const liveFixture: CarbonAnalyticsPayload = {
      scope: "platform",
      months: 12,
      period_start: "2025-12-31",
      period_end: "2026-12-31",
      summary: {
        total_co2e_kg: 382.5,
        gross_co2e_kg: 382.5,
        recovered_mass_kg: 1950,
        eligible_mass_kg: 1950,
        completed_items: 4,
        active_batches: 0,
        transport_emissions_kg: 0,
        transport_covered_items: 0,
        processing_emissions_kg: 0,
        adjustment_co2e_kg: 0,
        evidence_items_count: 0,
      },
      monthly_series: [{ month: "2026-12", co2e_kg: 382.5, mass_kg: 1950, items: 4 }],
      by_category: [{ category_name: "=SUM(1,2)", factor_kg_per_kg: 0.15, mass_kg: 1200, co2e_kg: 180 }],
      methodology: {
        version_code: "AGC-CO2E-2026.1",
        title: "Tham khảo nội bộ",
        source_reference: "Internal baseline",
        assumptions: "Not a verified credit",
        is_verified_standard: false,
        effective_from: "2026-01-01",
      },
    };

    const acct = computeCarbonAccounting(liveFixture);
    expect(acct.grossCo2eKg).toBe(382.5);
    expect(acct.netStatus).toBe("insufficient_transport_data");
    expect(acct.netCo2eKg).toBeNull();

    const csv = buildEsgCsvReport(liveFixture, "2027-01-01T00:00:00Z");
    expect(csv).toContain("\"'=SUM(1,2)\"");
    expect(csv).toContain("insufficient_transport_data");

    const bundle = buildEsgAuditBundle(
      liveFixture,
      [{ id: "e1", evidenceType: "weighbridge", verificationStatus: "self_declared", version: 1, verifiedMassKg: 1000, verifiedDistanceKm: null }],
      "2027-01-01T00:00:00Z"
    );
    expect(bundle.verified_carbon_credit).toBe(false);
    expect(bundle.iso_assured).toBe(false);
    expect(bundle.evidences.length).toBe(1);
  });
});
