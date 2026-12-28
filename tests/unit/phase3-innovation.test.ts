import { describe, expect, it } from "vitest";
import { parseVietnameseVoiceListing } from "@/modules/voice/parser";
import {
  computeMultiStopDistanceKm,
  estimateAdvancedLogistics,
  estimateCargoVolumeM3,
} from "@/modules/logistics/estimator";
import {
  buildConsolidationPlan,
  compareProcurementOptions,
  matchSupplyCandidates,
  type SourcingListingCandidate,
} from "@/modules/sourcing/matcher";
import { parseHarvestWindowMonths, summarizeSeasonalSupply } from "@/modules/seasons/catalog";

const CATEGORIES = [
  { id: "cat-rom", name: "Rơm rạ", slug: "rom-ra" },
  { id: "cat-vo-cf", name: "Vỏ cà phê", slug: "vo-ca-phe" },
  { id: "cat-trau", name: "Trấu", slug: "trau" },
];

describe("Phase 3 — Voice-to-listing parser", () => {
  it("parses exact Vietnamese prompt and harmonizes tonnes to kg price unit", () => {
    const res = parseVietnameseVoiceListing(
      "Tôi có 5 tấn rơm khô tại Khánh Hòa, muốn bán 2.000 đồng một ký.",
      CATEGORIES
    );
    expect(res.draft.categoryId).toBe("cat-rom");
    expect(res.draft.stock).toBe(5000);
    expect(res.draft.unit).toBe("kg");
    expect(res.draft.price).toBe(2000);
    expect(res.draft.region).toBe("Khánh Hòa");
    expect(res.conversionNote).toContain("5.000 kg");
    expect(res.missingFields).toEqual([]);
  });

  it("parses million/tonne pricing, moisture, season, and maps former province names", () => {
    const res = parseVietnameseVoiceListing(
      "2 tấn vỏ cà phê đóng bao tại Ninh Thuận giá 1,5 triệu một tấn độ ẩm 13% vụ Đông Xuân",
      CATEGORIES
    );
    expect(res.draft.categoryId).toBe("cat-vo-cf");
    expect(res.draft.stock).toBe(2);
    expect(res.draft.unit).toBe("tấn");
    expect(res.draft.price).toBe(1_500_000);
    expect(res.draft.region).toBe("Khánh Hòa");
    expect(res.draft.moisturePct).toBe(13);
    expect(res.draft.packagingType).toBe("Đóng bao");
    expect(res.draft.harvestWindow).toBe("Vụ Đông Xuân");
    expect(res.provinceNote).toContain("Ninh Thuận");
  });
});

describe("Phase 3 — Payload, volume & multi-stop logistics", () => {
  it("detects volume-limited trips for lightweight straw even within payload limit", () => {
    const vol = estimateCargoVolumeM3(2000, "rom-ra");
    expect(vol.densityKgPerM3).toBe(130);
    expect(vol.volumeM3).toBeCloseTo(15.38, 1);

    const res = estimateAdvancedLogistics({
      stops: [{ lat: 10.0452, lng: 105.7469 }],
      destination: { lat: 10.7769, lng: 106.7009 },
      weightKg: 2000,
      materialSlug: "rom-ra",
      carrierActualQuoteVnd: 2_500_000,
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const truck25 = res.alternatives.find((a) => a.vehicleClass === "truck_2_5t")!;
    expect(truck25.tripsByWeight).toBe(1);
    expect(truck25.tripsByVolume).toBe(2); // 15.38 / 14 = 2
    expect(truck25.trips).toBe(2);
    expect(truck25.limitingFactor).toBe("volume");
    expect(res.quoteType).toBe("estimated_straight_line");
    expect(res.actualQuoteComparison?.carrierActualQuoteVnd).toBe(2_500_000);
  });

  it("adds multi-stop distance & extra stop fees, and rejects invalid/estimated coords", () => {
    const singleDist = computeMultiStopDistanceKm(
      [{ lat: 10.0, lng: 105.7 }],
      { lat: 10.8, lng: 106.7 }
    );
    const multiDist = computeMultiStopDistanceKm(
      [
        { lat: 10.0, lng: 105.7 },
        { lat: 10.3, lng: 106.0 },
        { lat: 10.5, lng: 106.3 },
      ],
      { lat: 10.8, lng: 106.7 }
    );
    expect(multiDist).toBeGreaterThanOrEqual(singleDist);

    const res = estimateAdvancedLogistics({
      stops: [
        { lat: 10.0, lng: 105.7 },
        { lat: 10.3, lng: 106.0 },
      ],
      destination: { lat: 10.8, lng: 106.7 },
      weightKg: 1000,
      materialSlug: "ba-ca-phe",
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.stopsCount).toBe(2);
      expect(res.recommended.stopFeeVnd).toBeGreaterThan(0);
    }

    expect(
      estimateAdvancedLogistics({
        stops: [{ lat: 10.0, lng: 105.7, estimated: true }],
        destination: { lat: 10.8, lng: 106.7 },
        weightKg: 1000,
      })
    ).toEqual({ ok: false, reason: "ESTIMATED_COORDS_REJECTED" });
  });
});

describe("Phase 3 — Smart matching, multi-farmer aggregation & TCO", () => {
  const mkFarmer = (id: string, stock: number, price: number, lat: number, lng: number): SourcingListingCandidate => ({
    id,
    farmerId: `farmer-${id}`,
    title: `Rơm khô hộ ${id}`,
    price,
    unit: "kg",
    stock,
    region: "Cần Thơ",
    imageUrl: null,
    categoryId: "cat-rom",
    categoryName: "Rơm rạ",
    categorySlug: "rom-ra",
    weightPerUnitKg: { kg: 1 },
    minOrderQty: 100,
    moisturePct: 12,
    packagingType: "Ép kiện",
    harvestWindow: "Vụ Đông Xuân",
    bulkTiers: [{ min_qty: 3000, unit_price: price - 100 }],
    verifiedOrg: true,
    orgName: `HTX ${id}`,
    areaLat: lat,
    areaLng: lng,
  });

  const fiveFarmers = [
    mkFarmer("A", 3000, 2000, 10.0, 105.7),
    mkFarmer("B", 5000, 1950, 10.1, 105.8),
    mkFarmer("C", 4000, 2050, 10.2, 105.9),
    mkFarmer("D", 3000, 2100, 10.3, 106.0),
    mkFarmer("E", 5000, 2000, 10.4, 106.1),
  ];

  it("aggregates exact 20,000 kg across 5 farmers with zero duplicates and bulk discounts", () => {
    const plan = buildConsolidationPlan(
      fiveFarmers,
      {
        categoryId: "cat-rom",
        targetKg: 20_000,
        maxMoisturePct: 15,
        targetPricePerKg: 2000,
        destinationCoord: { lat: 10.77, lng: 106.7 },
      },
      "lowest_material_cost"
    );
    expect(plan.allocatedKg).toBe(20_000);
    expect(plan.shortfallKg).toBe(0);
    expect(plan.coveragePct).toBe(100);
    expect(plan.allocations).toHaveLength(5);
    const uniqueIds = new Set(plan.allocations.map((a) => a.listingId));
    expect(uniqueIds.size).toBe(5);
    expect(plan.bulkDiscountVnd).toBe(20_000 * 100); // each farmer >= 3000 kg
    expect(plan.logisticsEstimated).toBe(true);
    expect(plan.totalTcoVnd).toBe(plan.materialNetVnd + (plan.logisticsVnd ?? 0) + plan.handlingVnd + plan.stopFeeVnd);
    expect(plan.avgCostPerKgVnd).toBe(Math.round(plan.totalTcoVnd / 20_000));
  });

  it("reports shortfall honestly when total supply < target and compares TCO options", () => {
    const partial = buildConsolidationPlan(fiveFarmers.slice(0, 2), {
      categoryId: "cat-rom",
      targetKg: 20_000,
    });
    expect(partial.allocatedKg).toBe(8_000);
    expect(partial.shortfallKg).toBe(12_000);
    expect(partial.coveragePct).toBe(40);
    expect(partial.logisticsEstimated).toBe(false);

    const matches = matchSupplyCandidates(fiveFarmers, {
      categoryId: "cat-rom",
      targetKg: 4000,
      maxMoisturePct: 14,
      targetPricePerKg: 2000,
      region: "Cần Thơ",
      destinationCoord: { lat: 10.77, lng: 106.7 },
    });
    expect(matches[0].score).toBeGreaterThanOrEqual(matches[matches.length - 1].score);
    expect(matches[0].reasons.length).toBeGreaterThan(0);

    // BIG offers single-source convenience at a higher unit price (2,200 đ/kg) so TCO genuinely compares distinct strategies
    const options = compareProcurementOptions(
      [...fiveFarmers, mkFarmer("BIG", 25000, 2200, 10.1, 105.8)],
      { categoryId: "cat-rom", targetKg: 20_000, destinationCoord: { lat: 10.77, lng: 106.7 } }
    );
    expect(options.length).toBeGreaterThanOrEqual(2);
    expect(options[0].avgCostPerKgVnd).toBeLessThanOrEqual(options[options.length - 1].avgCostPerKgVnd);
  });
});

describe("Phase 3 — Seasonal supply map helpers", () => {
  it("parses Vietnamese seasons and keeps current vs projected volumes strictly separate", () => {
    expect(parseHarvestWindowMonths("Vụ Đông Xuân")).toEqual([2, 3, 4]);
    expect(parseHarvestWindowMonths("Tháng 3–5")).toEqual([3, 4, 5]);
    expect(parseHarvestWindowMonths("T11-T1")).toEqual([1, 11, 12]);
    expect(parseHarvestWindowMonths("Quanh năm")).toHaveLength(12);

    const summary = summarizeSeasonalSupply(
      [
        {
          id: "l1",
          title: "Rơm hiện có",
          region: "Cần Thơ",
          categoryId: "cat-rom",
          categoryName: "Rơm rạ",
          stock: 3000,
          unit: "kg",
          weightPerUnitKg: { kg: 1 },
          harvestWindow: "Vụ Đông Xuân",
          verifiedOrg: false,
          areaLat: 10.0,
          areaLng: 105.7,
        },
      ],
      [
        {
          id: "f1",
          title: "Rơm dự kiến 2027",
          region: "Sóc Trăng", // former name -> maps to TP. Cần Thơ!
          categoryId: "cat-rom",
          categoryName: "Rơm rạ",
          areaLat: 9.6,
          areaLng: 106.0,
          harvestMonthStart: 2,
          harvestMonthEnd: 4,
          seasonLabel: "Vụ Đông Xuân",
          projectedKg: 10000,
          dataStatus: "projected",
          notes: null,
        },
      ],
      { month: 3, categoryId: "cat-rom" }
    );

    expect(summary.totalCurrentKg).toBe(3000);
    expect(summary.totalProjectedKg).toBe(10000);
    expect(summary.regions).toHaveLength(1);
    expect(summary.regions[0].region).toBe("TP. Cần Thơ");
    expect(summary.regions[0].statuses).toContain("declared");
    expect(summary.regions[0].statuses).toContain("projected");
  });
});
