import { distanceKm, type LatLng } from "@/lib/geo";

export type VehicleClass = "motorbike" | "van_1t" | "truck_2_5t" | "truck_8t" | "container_20t";

export interface VehicleRate {
  labelVi: string;
  labelEn: string;
  maxPayloadKg: number;
  maxVolumeM3: number;
  baseFeeVnd: number;
  perKmVnd: number;
  handlingPerTonVnd: number;
  stopFeeVnd: number;
}

/**
 * Editable reference rate card (VND). Estimates ONLY — not binding freight quotes.
 */
export const VEHICLE_RATES: Record<VehicleClass, VehicleRate> = {
  motorbike: { labelVi: "Xe máy (≤100 kg)", labelEn: "Motorbike (≤100 kg)", maxPayloadKg: 100, maxVolumeM3: 0.35, baseFeeVnd: 20000, perKmVnd: 5000, handlingPerTonVnd: 0, stopFeeVnd: 10000 },
  van_1t: { labelVi: "Xe tải nhẹ 1 tấn", labelEn: "1-tonne van", maxPayloadKg: 1000, maxVolumeM3: 6.5, baseFeeVnd: 150000, perKmVnd: 11000, handlingPerTonVnd: 45000, stopFeeVnd: 60000 },
  truck_2_5t: { labelVi: "Xe tải 2,5 tấn", labelEn: "2.5-tonne truck", maxPayloadKg: 2500, maxVolumeM3: 14, baseFeeVnd: 280000, perKmVnd: 16000, handlingPerTonVnd: 40000, stopFeeVnd: 100000 },
  truck_8t: { labelVi: "Xe tải 8 tấn", labelEn: "8-tonne truck", maxPayloadKg: 8000, maxVolumeM3: 36, baseFeeVnd: 650000, perKmVnd: 26000, handlingPerTonVnd: 35000, stopFeeVnd: 180000 },
  container_20t: { labelVi: "Container 20 tấn", labelEn: "20-tonne container", maxPayloadKg: 20000, maxVolumeM3: 67, baseFeeVnd: 1400000, perKmVnd: 42000, handlingPerTonVnd: 30000, stopFeeVnd: 320000 },
};

/**
 * Reference bulk densities (kg/m3) for common agricultural byproducts.
 * Used only when exact cargo volume (m3) is not supplied by the user.
 */
export const MATERIAL_BULK_DENSITY_KG_PER_M3: Record<string, { densityKgPerM3: number; labelVi: string; labelEn: string }> = {
  "vo-xoai": { densityKgPerM3: 420, labelVi: "Vỏ xoài (~420 kg/m³)", labelEn: "Mango peels (~420 kg/m³)" },
  "hat-xoai": { densityKgPerM3: 520, labelVi: "Hạt xoài (~520 kg/m³)", labelEn: "Mango seeds (~520 kg/m³)" },
  "canh-la-xoai": { densityKgPerM3: 190, labelVi: "Cành tỉa & lá xoài (~190 kg/m³)", labelEn: "Pruned mango branches & leaves (~190 kg/m³)" },
  "ba-xoai-qua-loai": { densityKgPerM3: 580, labelVi: "Bã xoài & xoài loại (~580 kg/m³)", labelEn: "Mango pomace & culled fruit (~580 kg/m³)" },
  "rom-ra": { densityKgPerM3: 130, labelVi: "Rơm rạ khô (~130 kg/m³)", labelEn: "Dry rice straw (~130 kg/m³)" },
  "trau": { densityKgPerM3: 150, labelVi: "Vỏ trấu (~150 kg/m³)", labelEn: "Rice husk (~150 kg/m³)" },
  "vo-trau": { densityKgPerM3: 150, labelVi: "Vỏ trấu (~150 kg/m³)", labelEn: "Rice husk (~150 kg/m³)" },
  "tran": { densityKgPerM3: 150, labelVi: "Vỏ trấu (~150 kg/m³)", labelEn: "Rice husk (~150 kg/m³)" },
  "ba-ca-phe": { densityKgPerM3: 480, labelVi: "Bã cà phê (~480 kg/m³)", labelEn: "Coffee grounds (~480 kg/m³)" },
  "vo-ca-phe": { densityKgPerM3: 240, labelVi: "Vỏ cà phê khô (~240 kg/m³)", labelEn: "Dry coffee husk (~240 kg/m³)" },
  "vo-dua": { densityKgPerM3: 220, labelVi: "Vỏ / xơ dừa (~220 kg/m³)", labelEn: "Coconut husk (~220 kg/m³)" },
  "phan-chuong": { densityKgPerM3: 650, labelVi: "Phân chuồng (~650 kg/m³)", labelEn: "Manure (~650 kg/m³)" },
  "thai-mia": { densityKgPerM3: 180, labelVi: "Bã mía (~180 kg/m³)", labelEn: "Sugarcane bagasse (~180 kg/m³)" },
  "vo-trai-cay": { densityKgPerM3: 420, labelVi: "Vỏ trái cây (~420 kg/m³)", labelEn: "Fruit peels (~420 kg/m³)" },
  "default": { densityKgPerM3: 300, labelVi: "Phụ phẩm xoài khác (~300 kg/m³)", labelEn: "Other mango byproducts (~300 kg/m³)" },
};

export const MANGO_MATERIAL_KEYS = ["vo-xoai", "hat-xoai", "canh-la-xoai", "ba-xoai-qua-loai", "default"] as const;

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

export interface VehicleOptionEstimate {
  vehicleClass: VehicleClass;
  labelVi: string;
  labelEn: string;
  maxPayloadKg: number;
  maxVolumeM3: number;
  tripsByWeight: number;
  tripsByVolume: number;
  trips: number;
  limitingFactor: "weight" | "volume" | "balanced";
  baseFeeVnd: number;
  distanceFeeVnd: number;
  handlingFeeVnd: number;
  stopFeeVnd: number;
  totalVnd: number;
  costPerKgVnd: number;
}

export interface AdvancedLogisticsInput {
  stops: (VerifiedCoord | null | undefined)[];
  destination: VerifiedCoord | null | undefined;
  weightKg: number;
  volumeM3?: number | null;
  materialSlug?: string | null;
  roadDistanceKm?: number | null;
  carrierActualQuoteVnd?: number | null;
}

export type AdvancedLogisticsResult =
  | {
      ok: false;
      reason: "MISSING_COORDS" | "ESTIMATED_COORDS_REJECTED" | "OUT_OF_BOUNDS" | "INVALID_WEIGHT" | "INVALID_VOLUME";
    }
  | {
      ok: true;
      quoteType: "estimated_straight_line";
      distanceKm: number;
      distanceMethod: "haversine_straight_line" | "road_route";
      stopsCount: number;
      weightKg: number;
      volumeM3: number;
      densityKgPerM3: number;
      volumeSource: "manual" | "reference_density";
      recommended: VehicleOptionEstimate;
      alternatives: VehicleOptionEstimate[];
      actualQuoteComparison: {
        carrierActualQuoteVnd: number;
        deltaVnd: number;
        deltaPct: number;
      } | null;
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

export function estimateCargoVolumeM3(
  weightKg: number,
  materialSlug?: string | null
): { volumeM3: number; densityKgPerM3: number } {
  const key = (materialSlug || "default").trim().toLowerCase();
  const entry = MATERIAL_BULK_DENSITY_KG_PER_M3[key] ?? MATERIAL_BULK_DENSITY_KG_PER_M3.default;
  const vol = weightKg > 0 ? Math.round((weightKg / entry.densityKgPerM3) * 100) / 100 : 0;
  return { volumeM3: vol, densityKgPerM3: entry.densityKgPerM3 };
}

/**
 * Greedy nearest-neighbor straight-line chain across multiple pickup stops ending at destination.
 * Starts from the stop farthest from destination to avoid backtracking across the region.
 */
export function computeMultiStopDistanceKm(stops: LatLng[], destination: LatLng): number {
  if (stops.length === 0) return 0;
  if (stops.length === 1) return Math.round(distanceKm(stops[0], destination) * 100) / 100;

  const remaining = [...stops];
  // Start at the pickup farthest from destination
  let startIdx = 0;
  let maxDist = -1;
  for (let i = 0; i < remaining.length; i++) {
    const d = distanceKm(remaining[i], destination);
    if (d > maxDist) {
      maxDist = d;
      startIdx = i;
    }
  }
  let current = remaining.splice(startIdx, 1)[0];
  let total = 0;
  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = distanceKm(current, remaining[i]);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    total += bestDist;
    current = remaining.splice(bestIdx, 1)[0];
  }
  total += distanceKm(current, destination);
  return Math.round(total * 100) / 100;
}

/**
 * Transparent freight cost estimator (backward-compatible single-origin helper).
 * Strictly rejects missing, unverified/estimated, or out-of-Vietnam-bounds coordinates.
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

/**
 * Advanced Phase 3 logistics planner: considers BOTH payload (kg) and volume (m3),
 * supports multiple pickup stops, recommends the lowest-cost vehicle option,
 * and distinguishes straight-line estimates from actual carrier quotes.
 */
export function estimateAdvancedLogistics(input: AdvancedLogisticsInput): AdvancedLogisticsResult {
  const { stops, destination, weightKg, volumeM3, materialSlug, roadDistanceKm, carrierActualQuoteVnd } = input;
  if (!Number.isFinite(weightKg) || weightKg <= 0) {
    return { ok: false, reason: "INVALID_WEIGHT" };
  }
  if (volumeM3 !== undefined && volumeM3 !== null && (!Number.isFinite(volumeM3) || volumeM3 <= 0)) {
    return { ok: false, reason: "INVALID_VOLUME" };
  }
  if (!destination || !stops || stops.length === 0) {
    return { ok: false, reason: "MISSING_COORDS" };
  }
  const cleanStops: LatLng[] = [];
  for (const s of stops) {
    if (!s) return { ok: false, reason: "MISSING_COORDS" };
    if (s.estimated) return { ok: false, reason: "ESTIMATED_COORDS_REJECTED" };
    if (!inVietnamBounds(s)) return { ok: false, reason: "OUT_OF_BOUNDS" };
    cleanStops.push({ lat: s.lat, lng: s.lng });
  }
  if (destination.estimated) return { ok: false, reason: "ESTIMATED_COORDS_REJECTED" };
  if (!inVietnamBounds(destination)) return { ok: false, reason: "OUT_OF_BOUNDS" };

  const refVol = estimateCargoVolumeM3(weightKg, materialSlug);
  const manualVol = typeof volumeM3 === "number" && Number.isFinite(volumeM3) && volumeM3 > 0;
  const finalVolumeM3 = manualVol ? Math.round(volumeM3 * 100) / 100 : refVol.volumeM3;

  const useRoad = typeof roadDistanceKm === "number" && Number.isFinite(roadDistanceKm) && roadDistanceKm > 0;
  const roundedDist = useRoad
    ? Math.round(roadDistanceKm * 100) / 100
    : computeMultiStopDistanceKm(cleanStops, destination);

  const extraStops = Math.max(0, cleanStops.length - 1);
  const options: VehicleOptionEstimate[] = (Object.keys(VEHICLE_RATES) as VehicleClass[]).map((vehicleClass) => {
    const rate = VEHICLE_RATES[vehicleClass];
    const tripsByWeight = Math.max(1, Math.ceil(weightKg / rate.maxPayloadKg));
    const tripsByVolume = Math.max(1, Math.ceil(finalVolumeM3 / rate.maxVolumeM3));
    const trips = Math.max(tripsByWeight, tripsByVolume);
    const limitingFactor: VehicleOptionEstimate["limitingFactor"] =
      tripsByVolume > tripsByWeight ? "volume" : tripsByWeight > tripsByVolume ? "weight" : "balanced";
    const baseFeeVnd = trips * rate.baseFeeVnd;
    const distanceFeeVnd = Math.round(trips * roundedDist * rate.perKmVnd);
    const handlingFeeVnd = Math.round((weightKg / 1000) * rate.handlingPerTonVnd);
    const stopFeeVnd = extraStops * rate.stopFeeVnd;
    const totalVnd = baseFeeVnd + distanceFeeVnd + handlingFeeVnd + stopFeeVnd;
    return {
      vehicleClass,
      labelVi: rate.labelVi,
      labelEn: rate.labelEn,
      maxPayloadKg: rate.maxPayloadKg,
      maxVolumeM3: rate.maxVolumeM3,
      tripsByWeight,
      tripsByVolume,
      trips,
      limitingFactor,
      baseFeeVnd,
      distanceFeeVnd,
      handlingFeeVnd,
      stopFeeVnd,
      totalVnd,
      costPerKgVnd: Math.round(totalVnd / weightKg),
    };
  });

  options.sort((a, b) => a.totalVnd - b.totalVnd);
  const recommended = options[0];

  const actualQuoteComparison =
    typeof carrierActualQuoteVnd === "number" && Number.isFinite(carrierActualQuoteVnd) && carrierActualQuoteVnd >= 0
      ? {
          carrierActualQuoteVnd: Math.round(carrierActualQuoteVnd),
          deltaVnd: Math.round(carrierActualQuoteVnd) - recommended.totalVnd,
          deltaPct:
            recommended.totalVnd > 0
              ? Math.round(((Math.round(carrierActualQuoteVnd) - recommended.totalVnd) / recommended.totalVnd) * 1000) / 10
              : 0,
        }
      : null;

  return {
    ok: true,
    quoteType: "estimated_straight_line",
    distanceKm: roundedDist,
    distanceMethod: useRoad ? "road_route" : "haversine_straight_line",
    stopsCount: cleanStops.length,
    weightKg,
    volumeM3: finalVolumeM3,
    densityKgPerM3: refVol.densityKgPerM3,
    volumeSource: manualVol ? "manual" : "reference_density",
    recommended,
    alternatives: options,
    actualQuoteComparison,
  };
}

export interface CustomVehicleCapacityInput {
  weightKg: number;
  volumeM3?: number | null;
  materialSlug?: string | null;
  maxPayloadKg: number;
  maxVolumeM3: number;
}

export interface CustomVehicleCapacityResult {
  weightKg: number;
  volumeM3: number;
  densityKgPerM3: number;
  volumeSource: "manual" | "reference_density";
  maxPayloadKg: number;
  maxVolumeM3: number;
  tripsByWeight: number;
  tripsByVolume: number;
  requiredTrips: number;
  limitingFactor: "weight" | "volume" | "balanced";
  singleVehicleFits: boolean;
}

/**
 * Checks whether a single vehicle fits cargo by both payload (kg) and bulk volume (m3).
 * Example: 1,300 kg rice straw at 130 kg/m3 = 10 m3 -> exceeds an 8 m3 truck (2 trips, limitingFactor='volume').
 */
export function evaluateCustomVehicleCapacity(
  input: CustomVehicleCapacityInput
): CustomVehicleCapacityResult {
  const safeWeight = Math.max(0, Number.isFinite(input.weightKg) ? input.weightKg : 0);
  const safePayload = Math.max(1, Number.isFinite(input.maxPayloadKg) ? input.maxPayloadKg : 1);
  const safeMaxVol = Math.max(0.01, Number.isFinite(input.maxVolumeM3) ? input.maxVolumeM3 : 0.01);
  const ref = estimateCargoVolumeM3(safeWeight, input.materialSlug);
  const manualVol = typeof input.volumeM3 === "number" && Number.isFinite(input.volumeM3) && input.volumeM3 > 0;
  const volumeM3 = manualVol ? Math.round(input.volumeM3! * 100) / 100 : ref.volumeM3;

  const tripsByWeight = safeWeight > 0 ? Math.max(1, Math.ceil(safeWeight / safePayload)) : 0;
  const tripsByVolume = volumeM3 > 0 ? Math.max(1, Math.ceil(volumeM3 / safeMaxVol)) : 0;
  const requiredTrips = Math.max(tripsByWeight, tripsByVolume);
  const limitingFactor: CustomVehicleCapacityResult["limitingFactor"] =
    tripsByVolume > tripsByWeight ? "volume" : tripsByWeight > tripsByVolume ? "weight" : "balanced";

  return {
    weightKg: safeWeight,
    volumeM3,
    densityKgPerM3: ref.densityKgPerM3,
    volumeSource: manualVol ? "manual" : "reference_density",
    maxPayloadKg: safePayload,
    maxVolumeM3: safeMaxVol,
    tripsByWeight,
    tripsByVolume,
    requiredTrips,
    limitingFactor,
    singleVehicleFits: requiredTrips <= 1,
  };
}

export interface TransparentTcoInput {
  materialNetVnd: number;
  collectionFeeVnd?: number;
  freightQuoteVnd: number;
  loadingFeeVnd?: number;
  tollFeeVnd?: number;
  surchargeVnd?: number;
  inspectionLossVnd?: number;
  quoteIncludesLoading?: boolean;
  totalKg: number;
  assumptions?: string[];
}

export interface TransparentTcoResult {
  materialNetVnd: number;
  collectionFeeVnd: number;
  freightQuoteVnd: number;
  loadingFeeAppliedVnd: number;
  loadingFeeDeduplicated: boolean;
  tollFeeVnd: number;
  surchargeVnd: number;
  inspectionLossVnd: number;
  totalTcoVnd: number;
  avgCostPerKgVnd: number;
  assumptions: string[];
}

/**
 * Transparent TCO calculation ensuring loading/handling fees are never double-counted
 * when the carrier freight quote already includes loading.
 */
export function computeTransparentTco(input: TransparentTcoInput): TransparentTcoResult {
  const clean = (v?: number) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v) : 0);
  const materialNetVnd = clean(input.materialNetVnd);
  const collectionFeeVnd = clean(input.collectionFeeVnd);
  const freightQuoteVnd = clean(input.freightQuoteVnd);
  const rawLoading = clean(input.loadingFeeVnd);
  const loadingFeeDeduplicated = Boolean(input.quoteIncludesLoading && rawLoading > 0);
  const loadingFeeAppliedVnd = input.quoteIncludesLoading ? 0 : rawLoading;
  const tollFeeVnd = clean(input.tollFeeVnd);
  const surchargeVnd = clean(input.surchargeVnd);
  const inspectionLossVnd = clean(input.inspectionLossVnd);
  const totalTcoVnd =
    materialNetVnd +
    collectionFeeVnd +
    freightQuoteVnd +
    loadingFeeAppliedVnd +
    tollFeeVnd +
    surchargeVnd +
    inspectionLossVnd;
  const avgCostPerKgVnd = input.totalKg > 0 ? Math.round(totalTcoVnd / input.totalKg) : 0;
  const assumptions = [...(input.assumptions ?? [])];
  if (loadingFeeDeduplicated) {
    assumptions.push("Phí bốc xếp đã nằm trong báo giá vận tải — không cộng trùng lần hai.");
  }
  return {
    materialNetVnd,
    collectionFeeVnd,
    freightQuoteVnd,
    loadingFeeAppliedVnd,
    loadingFeeDeduplicated,
    tollFeeVnd,
    surchargeVnd,
    inspectionLossVnd,
    totalTcoVnd,
    avgCostPerKgVnd,
    assumptions,
  };
}
