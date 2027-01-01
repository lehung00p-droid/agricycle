import { describe, expect, it } from "vitest";
import {
  calculateCommercialFee,
  computeOperationalKpis,
  type KpiOrderRecord,
} from "../../src/modules/commercial/engine";

describe("Phase 9 Unit — Commercial fee engine & KPI dictionary", () => {
  it("QA-09-03: computes 2% fee on 1,000,000 VND, pilot waiver, partial refund & never charges live by default", () => {
    const std = calculateCommercialFee({
      grossVnd: 1_000_000,
      rateBps: 200,
      waiverPct: 0,
      feeVersion: "FEE-2027.2-STD",
      payer: "seller",
    });
    expect(std.calculatedFeeVnd).toBe(20_000);
    expect(std.waivedVnd).toBe(0);
    expect(std.netFeeVnd).toBe(20_000);
    expect(std.chargedLive).toBe(false);

    const pilot = calculateCommercialFee({
      grossVnd: 1_000_000,
      rateBps: 200,
      waiverPct: 100,
      feeVersion: "FEE-2027.1-PILOT",
      payer: "seller",
      liveChargingEnabled: true,
    });
    expect(pilot.calculatedFeeVnd).toBe(20_000);
    expect(pilot.waivedVnd).toBe(20_000);
    expect(pilot.netFeeVnd).toBe(0);
    expect(pilot.chargedLive).toBe(false);

    const partialRefund = calculateCommercialFee({
      grossVnd: 1_000_000,
      refundedVnd: 250_000,
      rateBps: 200,
      waiverPct: 0,
      feeVersion: "FEE-2027.2-STD",
      payer: "seller",
    });
    expect(partialRefund.netGrossVnd).toBe(750_000);
    expect(partialRefund.calculatedFeeVnd).toBe(15_000);
  });

  it("QA-09-05: separates demo/pilot scopes, deduplicates orderId, computes repeat buyers & marks missing timestamps unknown", () => {
    const fixture: KpiOrderRecord[] = [
      {
        orderId: "ord-1",
        scope: "pilot",
        status: "completed",
        buyerId: "b1",
        sellerId: "s1",
        netTotalVnd: 600_000,
        netFeeVnd: 12_000,
        chargedLive: false,
        hasEsgEvidence: true,
      },
      {
        orderId: "ord-2",
        scope: "pilot",
        status: "completed",
        buyerId: "b1",
        sellerId: "s2",
        netTotalVnd: 400_000,
        netFeeVnd: 8_000,
        chargedLive: false,
        hasEsgEvidence: false,
      },
      // Duplicate orderId must be ignored
      {
        orderId: "ord-2",
        scope: "pilot",
        status: "completed",
        buyerId: "b1",
        sellerId: "s2",
        netTotalVnd: 400_000,
        netFeeVnd: 8_000,
        chargedLive: false,
        hasEsgEvidence: false,
      },
      {
        orderId: "ord-3",
        scope: "pilot",
        status: "cancelled",
        buyerId: "b2",
        sellerId: "s1",
        netTotalVnd: 500_000,
        netFeeVnd: 10_000,
        chargedLive: false,
      },
      // Extra demo order must NOT leak into pilot scope
      {
        orderId: "ord-demo",
        scope: "demo",
        status: "completed",
        buyerId: "b9",
        sellerId: "s9",
        netTotalVnd: 9_999_999,
        netFeeVnd: 200_000,
        chargedLive: true,
        hasEsgEvidence: true,
      },
    ];

    const report = computeOperationalKpis(fixture, "pilot");
    expect(report.totalOrders).toBe(3);
    expect(report.completedOrders).toBe(2);
    expect(report.cancelledOrders).toBe(1);
    expect(report.gmvVnd).toBe(1_000_000);
    expect(report.estimatedRevenueVnd).toBe(20_000);
    expect(report.liveRevenueVnd).toBe(0);
    expect(report.fillRate).toBeCloseTo(2 / 3, 6);
    expect(report.activeBuyerCount).toBe(1);
    expect(report.repeatBuyerCount).toBe(1);
    expect(report.esgCoveredOrders).toBe(1);
    expect(report.esgCoverageRate).toBe(0.5);
    expect(report.onTimeDeliveryRate).toBeNull();
    expect(report.warnings).toContain("deduplicated_1_orders");
    expect(report.warnings).toContain("missing_delivery_timestamps");
  });
});
