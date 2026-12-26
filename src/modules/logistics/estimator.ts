import { distanceKm, type LatLng } from "@/lib/geo";

export type VehicleClass = "motorbike" | "van_1t" | "truck_2_5t" | "truck_8t" | "container_20t";

export interface VehicleRate {
  labelVi: string;
  labelEn: string;
  maxPayloadKg: number;
  baseFeeVnd: number;
  perKmVnd: number;
  handlingPerTonVnd: number;
}

/**
 * Editable reference rate card (VND). Estimates ONLY — not binding freight quotes.
 */
export const VEHICLE_RATES: Record<VehicleClass, VehicleRate> = {
  motorbike: { labelVi: "Xe máy (≤100 kg)", labelEn: "Motorbike (≤100 kg)", maxPayloadKg: 100, baseFeeVnd: 20000, perKmVnd: 5000, handlingPerTonVnd: 0 },
  van_1t: { labelVi: "Xe tải nhẹ 1 tấn", labelEn: "1-tonne van", maxPayloadKg: 1000, baseFeeVnd: 150000, perKmVnd: 11000, handlingPerTonVnd: 45000 },
  truck_2_5t: { labelVi: "Xe tải 2,5 tấn", labelEn: "2.5-tonne truck", maxPayloadKg: 2500, baseFeeVnd: 280000, perKmVnd: 16000, handlingPerTonVnd: 40000 },
  truck_8t: { labelVi: "Xe tải 8 tấn", labelEn: "8-tonne truck", maxPayloadKg: 8000, baseFeeVnd: 650000, perKmVnd: 26000, handlingPerTonVnd: 35000 },
  container_20t: { labelVi: "Container 20 tấn", labelEn: "20-tonne container", maxPayloadKg: 20000, baseFeeVnd: 1400000, perKmVnd: 42000, handlingPerTonVnd: 30000 },
};

export interface VerifiedCoord extends LatLng {
  estimated?: boolean;
}

export interface LogisticsEstimateInput {
  origin: VerifiedCoord | null | undefined;
  destination: VerifiedCoord | null | undefined;
  weightKg: number;
  vehicleClass: VehicleClass;
  roadDistanceKm?: number | null;
}

export type LogisticsEstimateResult =
  | {
      ok: false;
      reason: "MISSING_COORDS" | "ESTIMATED_COORDS_REJECTED" | "OUT_OF_BOUNDS" | "INVALID_WEIGHT";
    }
  | {
      ok: true;
      distanceKm: number;
      distanceMethod: "haversine_straight_line" | "road_route";
      trips: number;
      baseFeeVnd: number;
      distanceFeeVnd: number;
      handlingFeeVnd: number;
      totalVnd: number;
      vehicleClass: VehicleClass;
    };

function inVietnamBounds(p: LatLng): boolean {
  return (
    Number.isFinite(p.lat) &&
    Number.isFinite(p.lng) &&
    p.lat >= 8 &&
    p.lat <= 23.5 &&
    p.lng >= 102 &&
    p.lng <= 117
  );
}

/**
 * Transparent freight cost estimator. Strictly rejects missing, unverified/estimated,
 * or out-of-Vietnam-bounds coordinates — never falls back to synthetic locations.
 */
export function estimateLogisticsCost(input: LogisticsEstimateInput): LogisticsEstimateResult {
  const { origin, destination, weightKg, vehicleClass, roadDistanceKm } = input;
  if (!Number.isFinite(weightKg) || weightKg <= 0) {
    return { ok: false, reason: "INVALID_WEIGHT" };
  }
  if (!origin || !destination) {
    return { ok: false, reason: "MISSING_COORDS" };
  }
  if (origin.estimated || destination.estimated) {
    return { ok: false, reason: "ESTIMATED_COORDS_REJECTED" };
  }
  if (!inVietnamBounds(origin) || !inVietnamBounds(destination)) {
    return { ok: false, reason: "OUT_OF_BOUNDS" };
  }

  const rate = VEHICLE_RATES[vehicleClass];
  const useRoad = typeof roadDistanceKm === "number" && Number.isFinite(roadDistanceKm) && roadDistanceKm > 0;
  const dist = useRoad ? roadDistanceKm : distanceKm(origin, destination);
  const roundedDist = Math.round(dist * 100) / 100;

  const trips = Math.max(1, Math.ceil(weightKg / rate.maxPayloadKg));
  const baseFeeVnd = trips * rate.baseFeeVnd;
  const distanceFeeVnd = Math.round(trips * roundedDist * rate.perKmVnd);
  const handlingFeeVnd = Math.round((weightKg / 1000) * rate.handlingPerTonVnd);

  return {
    ok: true,
    distanceKm: roundedDist,
    distanceMethod: useRoad ? "road_route" : "haversine_straight_line",
    trips,
    baseFeeVnd,
    distanceFeeVnd,
    handlingFeeVnd,
    totalVnd: baseFeeVnd + distanceFeeVnd + handlingFeeVnd,
    vehicleClass,
  };
}
