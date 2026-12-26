import { describe, expect, it } from "vitest";
import { estimateLogisticsCost } from "@/modules/logistics/estimator";
import { generateQrSvg } from "@/modules/passport/qr";

describe("transparent logistics cost estimator", () => {
  it("rejects missing, estimated, out-of-bounds, and invalid weight inputs", () => {
    expect(estimateLogisticsCost({ origin: null, destination: { lat: 10.7, lng: 106.7 }, weightKg: 1000, vehicleClass: "van_1t" })).toEqual({
      ok: false,
      reason: "MISSING_COORDS",
    });
    expect(
      estimateLogisticsCost({
        origin: { lat: 10.0, lng: 105.7, estimated: true },
        destination: { lat: 10.7, lng: 106.7 },
        weightKg: 1000,
        vehicleClass: "van_1t",
      })
    ).toEqual({ ok: false, reason: "ESTIMATED_COORDS_REJECTED" });
    expect(
      estimateLogisticsCost({
        origin: { lat: 35.0, lng: 139.0 },
        destination: { lat: 10.7, lng: 106.7 },
        weightKg: 1000,
        vehicleClass: "van_1t",
      })
    ).toEqual({ ok: false, reason: "OUT_OF_BOUNDS" });
    expect(
      estimateLogisticsCost({
        origin: { lat: 10.0, lng: 105.7 },
        destination: { lat: 10.7, lng: 106.7 },
        weightKg: 0,
        vehicleClass: "van_1t",
      })
    ).toEqual({ ok: false, reason: "INVALID_WEIGHT" });
  });

  it("computes straight-line estimate and multi-trip scaling transparently", () => {
    const res = estimateLogisticsCost({
      origin: { lat: 10.0452, lng: 105.7469 },
      destination: { lat: 10.7769, lng: 106.7009 },
      weightKg: 3000,
      vehicleClass: "truck_2_5t",
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.distanceMethod).toBe("haversine_straight_line");
    expect(res.trips).toBe(2); // ceil(3000 / 2500) = 2
    expect(res.distanceKm).toBeGreaterThan(120);
    expect(res.distanceKm).toBeLessThan(150);
    expect(res.totalVnd).toBe(res.baseFeeVnd + res.distanceFeeVnd + res.handlingFeeVnd);
  });

  it("uses explicit roadDistanceKm when provided", () => {
    const res = estimateLogisticsCost({
      origin: { lat: 10.0452, lng: 105.7469 },
      destination: { lat: 10.7769, lng: 106.7009 },
      weightKg: 500,
      vehicleClass: "van_1t",
      roadDistanceKm: 170,
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.distanceMethod).toBe("road_route");
    expect(res.distanceKm).toBe(170);
    expect(res.trips).toBe(1);
  });
});

describe("pure-TS QR SVG generator", () => {
  it("generates deterministic, valid SVG markup for material passport URLs", () => {
    const url = "https://agricycle-vn.vercel.app/passport/AGC-20261226-DEMO01";
    const svg1 = generateQrSvg(url, 168);
    const svg2 = generateQrSvg(url, 168);
    expect(svg1).toBe(svg2);
    expect(svg1).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
    expect(svg1).toContain('width="168" height="168"');
    expect(svg1).toContain("<path d=");
    expect(svg1).toContain("</svg>");
  });
});
