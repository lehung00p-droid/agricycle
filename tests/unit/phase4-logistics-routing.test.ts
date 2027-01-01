import { describe, expect, it } from "vitest";
import { clearRouteCache, resolveRoute } from "@/modules/logistics/routing";
import { computeTransparentTco, evaluateCustomVehicleCapacity } from "@/modules/logistics/estimator";
import { buildConsolidationPlan, validateManualConsolidation, type SourcingListingCandidate } from "@/modules/sourcing/matcher";

describe("Phase 4 Unit — Routing adapter, volume/weight capacity, TCO & consolidation", () => {
  it("QA-04-03: handles road route success, timeout/no-route fallback, cache, and rounded coords warning", async () => {
    clearRouteCache();

    // Unconfigured fallback
    const unconf = await resolveRoute({
      origin: { lat: 12.1, lng: 109.1, precision: "area_rounded" },
      destination: { lat: 12.25, lng: 109.19, precision: "exact_verified" },
      provider: "disabled",
    });
    expect(unconf.ok).toBe(true);
    if (unconf.ok) {
      expect(unconf.isFallback).toBe(true);
      expect(unconf.fallbackReason).toBe("PROVIDER_UNCONFIGURED");
      expect(unconf.canConfirmBindingFreight).toBe(false);
      expect(unconf.warnings.some((w) => w.includes("làm tròn"))).toBe(true);
    }

    // OSRM success + cache hit
    let calls = 0;
    const okFetch = async () => {
      calls += 1;
      return new Response(JSON.stringify({ code: "Ok", routes: [{ distance: 26500, duration: 2400 }] }), { status: 200 });
    };
    const r1 = await resolveRoute(
      {
        origin: { lat: 12.12, lng: 109.11, precision: "exact_verified" },
        destination: { lat: 12.24, lng: 109.19, precision: "exact_verified" },
        provider: "osrm",
        providerUrl: "https://router.example.test",
      },
      okFetch as typeof fetch
    );
    expect(r1.ok).toBe(true);
    if (r1.ok) {
      expect(r1.isFallback).toBe(false);
      expect(r1.distanceKm).toBe(26.5);
      expect(r1.durationMin).toBe(40);
      expect(r1.canConfirmBindingFreight).toBe(true);
    }
    const r2 = await resolveRoute(
      {
        origin: { lat: 12.12, lng: 109.11, precision: "exact_verified" },
        destination: { lat: 12.24, lng: 109.19, precision: "exact_verified" },
        provider: "osrm",
        providerUrl: "https://router.example.test",
      },
      okFetch as typeof fetch
    );
    expect(r2.ok && r2.cached).toBe(true);
    expect(calls).toBe(1);

    // Timeout fallback
    const abortFetch = async () => {
      const e = new Error("Request aborted");
      e.name = "AbortError";
      throw e;
    };
    const timed = await resolveRoute(
      {
        origin: { lat: 10.77, lng: 106.7, precision: "exact_verified" },
        destination: { lat: 10.04, lng: 105.75, precision: "exact_verified" },
        provider: "osrm",
        providerUrl: "https://router.example.test",
        bypassCache: true,
      },
      abortFetch as typeof fetch
    );
    expect(timed.ok && timed.isFallback && timed.fallbackReason === "TIMEOUT").toBe(true);

    // No route fallback
    const noRouteFetch = async () => new Response(JSON.stringify({ code: "NoRoute", routes: [] }), { status: 200 });
    const nr = await resolveRoute(
      {
        origin: { lat: 10.77, lng: 106.7, precision: "exact_verified" },
        destination: { lat: 16.05, lng: 108.2, precision: "exact_verified" },
        provider: "osrm",
        providerUrl: "https://router.example.test",
        bypassCache: true,
      },
      noRouteFetch as typeof fetch
    );
    expect(nr.ok && nr.isFallback && nr.fallbackReason === "NO_ROUTE").toBe(true);
  });

  it("QA-04-04: flags volume overflow (1300kg straw @ 130kg/m3 = 10m3 vs 2000kg/8m3) and deduplicates loading in TCO", () => {
    const cap = evaluateCustomVehicleCapacity({
      weightKg: 1300,
      materialSlug: "rom-ra",
      maxPayloadKg: 2000,
      maxVolumeM3: 8,
    });
    expect(cap.volumeM3).toBe(10);
    expect(cap.tripsByWeight).toBe(1);
    expect(cap.tripsByVolume).toBe(2);
    expect(cap.requiredTrips).toBe(2);
    expect(cap.limitingFactor).toBe("volume");
    expect(cap.singleVehicleFits).toBe(false);

    const tco = computeTransparentTco({
      materialNetVnd: 1500000,
      collectionFeeVnd: 100000,
      freightQuoteVnd: 500000,
      loadingFeeVnd: 80000,
      tollFeeVnd: 30000,
      surchargeVnd: 20000,
      inspectionLossVnd: 50000,
      quoteIncludesLoading: true,
      totalKg: 1000,
    });
    expect(tco.loadingFeeDeduplicated).toBe(true);
    expect(tco.loadingFeeAppliedVnd).toBe(0);
    expect(tco.totalTcoVnd).toBe(2200000);
    expect(tco.avgCostPerKgVnd).toBe(2200);
  });

  it("QA-04-05: aggregates 600+700 -> 1000kg, excludes high-moisture source, reports shortfall on 2000kg, validates manual edits", () => {
    const base: Omit<SourcingListingCandidate, "id" | "title" | "stock" | "moisturePct"> = {
      farmerId: "f1",
      price: 2000,
      unit: "kg",
      region: "Khánh Hòa",
      imageUrl: null,
      categoryId: "cat-1",
      categoryName: "Rơm rạ",
      categorySlug: "rom-ra",
      weightPerUnitKg: { kg: 1 },
      minOrderQty: 100,
      packagingType: null,
      harvestWindow: null,
      bulkTiers: [],
      verifiedOrg: false,
      orgName: null,
      areaLat: 12.1,
      areaLng: 109.1,
    };
    const candidates: SourcingListingCandidate[] = [
      { ...base, id: "A", title: "Nguồn A", stock: 600, moisturePct: 12 },
      { ...base, id: "B", title: "Nguồn B", stock: 700, moisturePct: 13 },
      { ...base, id: "C", title: "Nguồn ẩm cao", stock: 900, moisturePct: 35 },
    ];

    const plan1000 = buildConsolidationPlan(candidates, { targetKg: 1000, maxMoisturePct: 15 });
    expect(plan1000.allocatedKg).toBe(1000);
    expect(plan1000.shortfallKg).toBe(0);
    expect(plan1000.allocations.some((a) => a.listingId === "C")).toBe(false);
    expect(plan1000.rejectedSources?.some((r) => r.listingId === "C" && r.reasons.some((x) => x.includes("Độ ẩm")))).toBe(true);

    const plan2000 = buildConsolidationPlan(candidates, { targetKg: 2000, maxMoisturePct: 15 });
    expect(plan2000.allocatedKg).toBe(1300);
    expect(plan2000.shortfallKg).toBe(700);
    expect((plan2000.alternativeSuggestions ?? []).length).toBeGreaterThan(0);

    const manualBad = validateManualConsolidation(candidates, [
      { listingId: "A", quantity: 50 }, // below MOQ 100
      { listingId: "B", quantity: 800 }, // exceeds stock 700
      { listingId: "A", quantity: 100 }, // duplicate
    ]);
    expect(manualBad.ok).toBe(false);
    expect(manualBad.errors.length).toBeGreaterThanOrEqual(3);
  });
});
