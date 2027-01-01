import { unitWeightKg } from "@/lib/carbon";
import { effectiveUnitPrice, normalizeBulkTiers, type BulkTier } from "@/lib/pricing";
import { normalizeVi, resolveOfficialProvinceName } from "@/lib/vietnam-places";
import { estimateAdvancedLogistics, type VehicleClass } from "@/modules/logistics/estimator";

export interface SourcingListingCandidate {
  id: string;
  farmerId: string;
  title: string;
  price: number;
  unit: string;
  stock: number;
  region: string | null;
  imageUrl: string | null;
  categoryId: string | null;
  categoryName: string | null;
  categorySlug: string | null;
  weightPerUnitKg: Record<string, number> | null;
  minOrderQty: number;
  moisturePct: number | null;
  packagingType: string | null;
  harvestWindow: string | null;
  bulkTiers: BulkTier[];
  verifiedOrg: boolean;
  orgName: string | null;
  areaLat: number | null;
  areaLng: number | null;
}

export interface SourcingQuery {
  categoryId?: string | null;
  keyword?: string | null;
  targetKg: number;
  maxMoisturePct?: number | null;
  targetPricePerKg?: number | null;
  region?: string | null;
  harvestWindow?: string | null;
  destinationCoord?: { lat: number; lng: number } | null;
  maxRadiusKm?: number | null;
  maxStops?: number | null;
  vehicleMaxPayloadKg?: number | null;
  vehicleMaxVolumeM3?: number | null;
}

export interface RejectedSourceReason {
  listingId: string;
  title: string;
  reasons: string[];
}

export interface MatchedCandidate {
  candidate: SourcingListingCandidate;
  unitWeightKg: number;
  availableKg: number;
  moqKg: number;
  effectiveUnitPriceVnd: number;
  effectivePricePerKgVnd: number;
  estimatedLogisticsVnd: number | null;
  estimatedDistanceKm: number | null;
  score: number;
  reasons: string[];
  warnings: string[];
}

export interface ConsolidationAllocation {
  listingId: string;
  farmerId: string;
  title: string;
  region: string | null;
  unit: string;
  imageUrl: string | null;
  stock: number;
  minOrderQty: number;
  bulkTiers: BulkTier[];
  allocatedQty: number;
  allocatedKg: number;
  baseUnitPriceVnd: number;
  unitPriceVnd: number;
  materialBaseVnd: number;
  bulkDiscountVnd: number;
  materialNetVnd: number;
  hasCoords: boolean;
}

export type ConsolidationStrategy = "lowest_landed_cost" | "lowest_material_cost" | "fewest_stops";

export interface ConsolidationPlanResult {
  strategy: ConsolidationStrategy;
  targetKg: number;
  allocatedKg: number;
  shortfallKg: number;
  coveragePct: number;
  allocations: ConsolidationAllocation[];
  materialBaseVnd: number;
  bulkDiscountVnd: number;
  materialNetVnd: number;
  logisticsEstimated: boolean;
  logisticsReason: string | null;
  logisticsVnd: number | null;
  handlingVnd: number;
  stopFeeVnd: number;
  distanceKm: number | null;
  vehicleClass: VehicleClass | null;
  vehicleLabelVi: string | null;
  trips: number | null;
  totalTcoVnd: number;
  avgCostPerKgVnd: number;
  rejectedSources?: RejectedSourceReason[];
  alternativeSuggestions?: string[];
  vehicleFits?: boolean | null;
}

export interface ProcurementOptionTco extends ConsolidationPlanResult {
  id: string;
  labelVi: string;
  labelEn: string;
}

function getUnitKg(c: SourcingListingCandidate): number {
  const w = unitWeightKg(c.weightPerUnitKg, c.unit);
  return w && w > 0 ? w : 1;
}

function matchesBaseFilters(c: SourcingListingCandidate, q: SourcingQuery): boolean {
  if (c.stock <= 0) return false;
  if (q.categoryId && c.categoryId !== q.categoryId) return false;
  if (q.keyword && q.keyword.trim()) {
    const kw = normalizeVi(q.keyword);
    const hay = normalizeVi(`${c.title} ${c.categoryName ?? ""} ${c.region ?? ""}`);
    if (!hay.includes(kw)) return false;
  }
  if (typeof q.maxMoisturePct === "number" && Number.isFinite(q.maxMoisturePct)) {
    if (c.moisturePct !== null && c.moisturePct > q.maxMoisturePct) return false;
  }
  return true;
}

/**
 * Ranks active listings for a buyer's sourcing query with transparent explanations.
 * Never fabricates coordinates, moisture, or freight costs.
 */
export function matchSupplyCandidates(
  candidates: SourcingListingCandidate[],
  query: SourcingQuery
): MatchedCandidate[] {
  const desiredRegion = qRegionNorm(query.region);
  const desiredSeason = normalizeVi(query.harvestWindow ?? "");
  const results: MatchedCandidate[] = [];

  for (const c of candidates) {
    if (!matchesBaseFilters(c, query)) continue;
    const wKg = getUnitKg(c);
    const availableKg = Math.round(c.stock * wKg * 100) / 100;
    const moq = Math.max(1, c.minOrderQty || 1);
    const moqKg = Math.round(moq * wKg * 100) / 100;

    // Evaluate price at the buyer's desired quantity clamped to [moq, stock]
    const desiredUnits = Math.max(moq, Math.min(c.stock, Math.ceil(Math.max(1, query.targetKg) / wKg)));
    const tiers = normalizeBulkTiers(c.bulkTiers);
    const effUnit = effectiveUnitPrice(c.price, tiers, desiredUnits);
    const effPerKg = Math.round(effUnit / wKg);

    let score = 40;
    const reasons: string[] = [];
    const warnings: string[] = [];

    if (c.verifiedOrg) {
      score += 12;
      reasons.push("Tổ chức/HTX đã xác minh");
    }

    if (availableKg >= query.targetKg) {
      score += 18;
      reasons.push("Đủ 100% khối lượng từ 1 nguồn");
    } else if (availableKg >= query.targetKg * 0.2) {
      score += 10;
      reasons.push(`Đáp ứng ${Math.round((availableKg / query.targetKg) * 100)}% nhu cầu`);
    } else {
      warnings.push(`Chỉ còn ${availableKg.toLocaleString("vi-VN")} kg`);
    }

    if (typeof query.targetPricePerKg === "number" && query.targetPricePerKg > 0) {
      if (effPerKg <= query.targetPricePerKg) {
        score += 18;
        reasons.push(`Giá quy đổi ${effPerKg.toLocaleString("vi-VN")} đ/kg đạt mức mục tiêu`);
      } else if (effPerKg <= query.targetPricePerKg * 1.15) {
        score += 8;
        warnings.push(`Cao hơn giá mục tiêu ${Math.round(((effPerKg - query.targetPricePerKg) / query.targetPricePerKg) * 100)}%`);
      } else {
        warnings.push(`Cao hơn giá mục tiêu (${effPerKg.toLocaleString("vi-VN")} đ/kg)`);
      }
    } else {
      score += 8;
    }

    if (typeof query.maxMoisturePct === "number" && Number.isFinite(query.maxMoisturePct)) {
      if (c.moisturePct !== null && c.moisturePct <= query.maxMoisturePct) {
        score += 8;
        reasons.push(`Độ ẩm tự khai ${c.moisturePct}% đạt chuẩn`);
      } else if (c.moisturePct === null) {
        warnings.push("Chưa khai báo độ ẩm (cần hỏi người bán)");
      }
    }

    if (desiredRegion) {
      const cReg = qRegionNorm(c.region);
      if (cReg && (cReg.includes(desiredRegion) || desiredRegion.includes(cReg))) {
        score += 10;
        reasons.push(`Cùng khu vực ${c.region}`);
      }
    }

    if (desiredSeason && c.harvestWindow) {
      if (normalizeVi(c.harvestWindow).includes(desiredSeason)) {
        score += 6;
        reasons.push(`Khớp mùa vụ ${c.harvestWindow}`);
      }
    }

    if (effUnit < c.price) {
      reasons.push(`Áp dụng giá sỉ ${effUnit.toLocaleString("vi-VN")} đ/${c.unit}`);
    }

    let estimatedLogisticsVnd: number | null = null;
    let estimatedDistanceKm: number | null = null;
    if (
      query.destinationCoord &&
      c.areaLat !== null &&
      c.areaLng !== null &&
      Number.isFinite(c.areaLat) &&
      Number.isFinite(c.areaLng)
    ) {
      const logRes = estimateAdvancedLogistics({
        stops: [{ lat: c.areaLat, lng: c.areaLng }],
        destination: query.destinationCoord,
        weightKg: Math.min(availableKg, query.targetKg),
        materialSlug: c.categorySlug,
      });
      if (logRes.ok) {
        estimatedLogisticsVnd = logRes.recommended.totalVnd;
        estimatedDistanceKm = logRes.distanceKm;
        if (logRes.distanceKm <= 80) {
          score += 8;
          reasons.push(`Gần điểm giao (~${Math.round(logRes.distanceKm)} km đường chim bay)`);
        }
      }
    } else if (query.destinationCoord) {
      warnings.push("Thiếu tọa độ khu vực công khai để ước tính cước");
    }

    if (moqKg > query.targetKg) {
      score -= 20;
      warnings.push(`MOQ (${moqKg.toLocaleString("vi-VN")} kg) vượt nhu cầu`);
    }

    results.push({
      candidate: c,
      unitWeightKg: wKg,
      availableKg,
      moqKg,
      effectiveUnitPriceVnd: effUnit,
      effectivePricePerKgVnd: effPerKg,
      estimatedLogisticsVnd,
      estimatedDistanceKm,
      score: Math.max(0, Math.min(100, Math.round(score))),
      reasons,
      warnings,
    });
  }

  return results.sort((a, b) => b.score - a.score || a.effectivePricePerKgVnd - b.effectivePricePerKgVnd);
}

function qRegionNorm(raw?: string | null): string {
  if (!raw || !raw.trim()) return "";
  return normalizeVi(resolveOfficialProvinceName(raw).replace(/^TP\.\s*/i, ""));
}

/**
 * Multi-farmer aggregation planner. Prevents duplicate listing allocation, respects MOQ and stock,
 * applies wholesale bulk tiers, and computes honest TCO with straight-line logistics when coords exist.
 */
export function buildConsolidationPlan(
  candidates: SourcingListingCandidate[],
  query: SourcingQuery,
  strategy: ConsolidationStrategy = "lowest_landed_cost",
  onlySingleListingId?: string
): ConsolidationPlanResult {
  const rejectedSources: RejectedSourceReason[] = [];
  const pool: SourcingListingCandidate[] = [];
  for (const c of candidates) {
    if (onlySingleListingId && c.id !== onlySingleListingId) continue;
    const rejReasons: string[] = [];
    if (c.stock <= 0) rejReasons.push("Hết tồn kho khả dụng");
    if (query.categoryId && c.categoryId !== query.categoryId) rejReasons.push("Khác danh mục phụ phẩm");
    if (query.keyword && query.keyword.trim()) {
      const kw = normalizeVi(query.keyword);
      const hay = normalizeVi(`${c.title} ${c.categoryName ?? ""} ${c.region ?? ""}`);
      if (!hay.includes(kw)) rejReasons.push("Không khớp từ khóa");
    }
    if (typeof query.maxMoisturePct === "number" && Number.isFinite(query.maxMoisturePct)) {
      if (c.moisturePct !== null && c.moisturePct > query.maxMoisturePct) {
        rejReasons.push(`Độ ẩm ${c.moisturePct}% vượt ngưỡng tối đa ${query.maxMoisturePct}%`);
      }
    }
    if (
      typeof query.maxRadiusKm === "number" &&
      query.maxRadiusKm > 0 &&
      query.destinationCoord &&
      c.areaLat !== null &&
      c.areaLng !== null
    ) {
      const estDist = estimateAdvancedLogistics({
        stops: [{ lat: c.areaLat, lng: c.areaLng }],
        destination: query.destinationCoord,
        weightKg: Math.max(1, c.stock * getUnitKg(c)),
        materialSlug: c.categorySlug,
      });
      if (estDist.ok && estDist.distanceKm > query.maxRadiusKm) {
        rejReasons.push(`Ngoài bán kính ${query.maxRadiusKm} km (~${estDist.distanceKm} km)`);
      }
    }
    if (rejReasons.length > 0) {
      rejectedSources.push({ listingId: c.id, title: c.title, reasons: rejReasons });
      continue;
    }
    pool.push(c);
  }

  const ranked = pool
    .map((c) => {
      const wKg = getUnitKg(c);
      const maxUnits = c.stock;
      const moq = Math.max(1, c.minOrderQty || 1);
      const estUnits = Math.max(moq, Math.min(maxUnits, Math.ceil(Math.max(1, query.targetKg) / wKg)));
      const effUnit = effectiveUnitPrice(c.price, normalizeBulkTiers(c.bulkTiers), estUnits);
      const effPerKg = effUnit / wKg;
      let logPerKg = 0;
      if (
        strategy === "lowest_landed_cost" &&
        query.destinationCoord &&
        c.areaLat !== null &&
        c.areaLng !== null
      ) {
        const est = estimateAdvancedLogistics({
          stops: [{ lat: c.areaLat, lng: c.areaLng }],
          destination: query.destinationCoord,
          weightKg: Math.min(maxUnits * wKg, query.targetKg),
          materialSlug: c.categorySlug,
        });
        if (est.ok) logPerKg = est.recommended.costPerKgVnd;
      }
      return { c, wKg, moq, maxUnits, effPerKg, landedPerKg: effPerKg + logPerKg, availableKg: maxUnits * wKg };
    })
    .filter((entry) => entry.moq <= entry.maxUnits);

  if (strategy === "fewest_stops") {
    ranked.sort((a, b) => b.availableKg - a.availableKg || a.effPerKg - b.effPerKg);
  } else if (strategy === "lowest_material_cost") {
    ranked.sort((a, b) => a.effPerKg - b.effPerKg || b.availableKg - a.availableKg);
  } else {
    ranked.sort((a, b) => a.landedPerKg - b.landedPerKg || b.availableKg - a.availableKg);
  }

  const usedIds = new Set<string>();
  const allocations: ConsolidationAllocation[] = [];
  let remainingKg = Math.max(0, query.targetKg);
  const stopCoords: { lat: number; lng: number }[] = [];
  let allHaveCoords = true;

  for (const item of ranked) {
    if (remainingKg <= 0.001) break;
    if (typeof query.maxStops === "number" && query.maxStops > 0 && allocations.length >= query.maxStops) {
      rejectedSources.push({
        listingId: item.c.id,
        title: item.c.title,
        reasons: [`Vượt giới hạn tối đa ${query.maxStops} điểm lấy`],
      });
      continue;
    }
    if (usedIds.has(item.c.id)) continue;

    const needUnits = Math.ceil(remainingKg / item.wKg);
    if (needUnits < item.moq) {
      rejectedSources.push({
        listingId: item.c.id,
        title: item.c.title,
        reasons: [`MOQ (${item.moq} ${item.c.unit}) lớn hơn phần còn thiếu (${needUnits} ${item.c.unit})`],
      });
      continue;
    }
    const qty = Math.min(item.maxUnits, Math.max(item.moq, needUnits));
    const allocatedKg = Math.round(qty * item.wKg * 100) / 100;
    const tiers = normalizeBulkTiers(item.c.bulkTiers);
    const unitPriceVnd = effectiveUnitPrice(item.c.price, tiers, qty);
    const materialBaseVnd = Math.round(item.c.price * qty);
    const materialNetVnd = Math.round(unitPriceVnd * qty);
    const hasCoords = item.c.areaLat !== null && item.c.areaLng !== null;
    if (hasCoords) stopCoords.push({ lat: item.c.areaLat!, lng: item.c.areaLng! });
    else allHaveCoords = false;

    usedIds.add(item.c.id);
    allocations.push({
      listingId: item.c.id,
      farmerId: item.c.farmerId,
      title: item.c.title,
      region: item.c.region,
      unit: item.c.unit,
      imageUrl: item.c.imageUrl,
      stock: item.c.stock,
      minOrderQty: item.moq,
      bulkTiers: tiers,
      allocatedQty: qty,
      allocatedKg,
      baseUnitPriceVnd: item.c.price,
      unitPriceVnd,
      materialBaseVnd,
      bulkDiscountVnd: Math.max(0, materialBaseVnd - materialNetVnd),
      materialNetVnd,
      hasCoords,
    });
    remainingKg = Math.max(0, Math.round((remainingKg - allocatedKg) * 100) / 100);
  }

  const allocatedKg = Math.round(allocations.reduce((s, a) => s + a.allocatedKg, 0) * 100) / 100;
  const shortfallKg = Math.max(0, Math.round((query.targetKg - allocatedKg) * 100) / 100);
  const coveragePct = query.targetKg > 0 ? Math.min(100, Math.round((allocatedKg / query.targetKg) * 100)) : 0;
  const materialBaseVnd = allocations.reduce((s, a) => s + a.materialBaseVnd, 0);
  const bulkDiscountVnd = allocations.reduce((s, a) => s + a.bulkDiscountVnd, 0);
  const materialNetVnd = allocations.reduce((s, a) => s + a.materialNetVnd, 0);

  let logisticsEstimated = false;
  let logisticsReason: string | null = null;
  let logisticsVnd: number | null = null;
  let handlingVnd = 0;
  let stopFeeVnd = 0;
  let distanceKm: number | null = null;
  let vehicleClass: VehicleClass | null = null;
  let vehicleLabelVi: string | null = null;
  let trips: number | null = null;

  if (allocations.length === 0) {
    logisticsReason = "Chưa có nguồn cung phù hợp để ước tính vận chuyển.";
  } else if (!query.destinationCoord) {
    logisticsReason = "Chọn điểm giao hàng để ước tính chi phí vận chuyển đường chim bay.";
  } else if (!allHaveCoords) {
    logisticsReason = "Một số nông hộ chưa chia sẻ tọa độ khu vực — chưa tính cước vận chuyển để tránh số liệu sai lệch.";
  } else {
    const slug = pool[0]?.categorySlug ?? null;
    const est = estimateAdvancedLogistics({
      stops: stopCoords,
      destination: query.destinationCoord,
      weightKg: allocatedKg,
      materialSlug: slug,
    });
    if (est.ok) {
      logisticsEstimated = true;
      handlingVnd = est.recommended.handlingFeeVnd;
      stopFeeVnd = est.recommended.stopFeeVnd;
      logisticsVnd = est.recommended.baseFeeVnd + est.recommended.distanceFeeVnd;
      distanceKm = est.distanceKm;
      vehicleClass = est.recommended.vehicleClass;
      vehicleLabelVi = est.recommended.labelVi;
      trips = est.recommended.trips;
    } else {
      logisticsReason = "Không thể ước tính vận chuyển với tọa độ hiện tại.";
    }
  }

  const totalTcoVnd = materialNetVnd + (logisticsVnd ?? 0) + handlingVnd + stopFeeVnd;
  const avgCostPerKgVnd = allocatedKg > 0 ? Math.round(totalTcoVnd / allocatedKg) : 0;

  const alternativeSuggestions: string[] = [];
  if (shortfallKg > 0) {
    alternativeSuggestions.push(
      `Thiếu ${shortfallKg.toLocaleString("vi-VN")} kg so với mục tiêu ${query.targetKg.toLocaleString("vi-VN")} kg.`
    );
    if (rejectedSources.some((r) => r.reasons.some((x) => x.includes("Độ ẩm")))) {
      alternativeSuggestions.push("Cân nhắc nới lỏng ngưỡng độ ẩm hoặc bổ sung nguồn phơi khô.");
    }
    if (typeof query.maxRadiusKm === "number") {
      alternativeSuggestions.push("Mở rộng bán kính thu gom hoặc ghép qua điểm tập kết trung gian.");
    }
    alternativeSuggestions.push("Đăng nhu cầu thu mua trên /demands để các hộ/HTX khác chào hàng bổ sung.");
  }

  let vehicleFits: boolean | null = null;
  if (
    allocatedKg > 0 &&
    typeof query.vehicleMaxPayloadKg === "number" &&
    query.vehicleMaxPayloadKg > 0
  ) {
    const fitsWeight = allocatedKg <= query.vehicleMaxPayloadKg;
    let fitsVol = true;
    if (typeof query.vehicleMaxVolumeM3 === "number" && query.vehicleMaxVolumeM3 > 0) {
      const slug = pool[0]?.categorySlug ?? null;
      const estVol = estimateAdvancedLogistics({
        stops: stopCoords.length > 0 ? stopCoords : [{ lat: 10.78, lng: 106.7 }],
        destination: query.destinationCoord ?? { lat: 10.78, lng: 106.7 },
        weightKg: allocatedKg,
        materialSlug: slug,
      });
      if (estVol.ok) {
        fitsVol = estVol.volumeM3 <= query.vehicleMaxVolumeM3;
      }
    }
    vehicleFits = fitsWeight && fitsVol;
  }

  return {
    strategy,
    targetKg: query.targetKg,
    allocatedKg,
    shortfallKg,
    coveragePct,
    allocations,
    materialBaseVnd,
    bulkDiscountVnd,
    materialNetVnd,
    logisticsEstimated,
    logisticsReason,
    logisticsVnd,
    handlingVnd,
    stopFeeVnd,
    distanceKm,
    vehicleClass,
    vehicleLabelVi,
    trips,
    totalTcoVnd,
    avgCostPerKgVnd,
    rejectedSources,
    alternativeSuggestions,
    vehicleFits,
  };
}

export interface ManualSelectionItem {
  listingId: string;
  quantity: number;
}

export interface ManualConsolidationCheck {
  ok: boolean;
  errors: string[];
  totalAllocatedKg: number;
}

/**
 * Re-validates a manually adjusted multi-source selection against live stock, MOQ,
 * and duplicate selections before locking a consolidation plan or order.
 */
export function validateManualConsolidation(
  candidates: SourcingListingCandidate[],
  selections: ManualSelectionItem[]
): ManualConsolidationCheck {
  const byId = new Map(candidates.map((c) => [c.id, c]));
  const seen = new Set<string>();
  const errors: string[] = [];
  let totalAllocatedKg = 0;

  for (const sel of selections) {
    if (seen.has(sel.listingId)) {
      errors.push(`Nguồn ${sel.listingId} bị phân bổ trùng lặp.`);
      continue;
    }
    seen.add(sel.listingId);
    const c = byId.get(sel.listingId);
    if (!c) {
      errors.push(`Không tìm thấy nguồn hàng ${sel.listingId}.`);
      continue;
    }
    if (!Number.isInteger(sel.quantity) || sel.quantity <= 0) {
      errors.push(`${c.title}: số lượng phân bổ phải là số nguyên dương.`);
      continue;
    }
    const moq = Math.max(1, c.minOrderQty || 1);
    if (sel.quantity < moq) {
      errors.push(`${c.title}: số lượng (${sel.quantity}) thấp hơn MOQ (${moq}).`);
    }
    if (sel.quantity > c.stock) {
      errors.push(`${c.title}: số lượng (${sel.quantity}) vượt tồn kho khả dụng (${c.stock}).`);
    }
    totalAllocatedKg += Math.round(sel.quantity * getUnitKg(c) * 100) / 100;
  }

  return { ok: errors.length === 0, errors, totalAllocatedKg: Math.round(totalAllocatedKg * 100) / 100 };
}

/**
 * Compares up to 3 distinct procurement options side-by-side with full TCO breakdown.
 */
export function compareProcurementOptions(
  candidates: SourcingListingCandidate[],
  query: SourcingQuery
): ProcurementOptionTco[] {
  const options: ProcurementOptionTco[] = [];
  const seenSigs = new Set<string>();

  const pushUnique = (id: string, labelVi: string, labelEn: string, plan: ConsolidationPlanResult) => {
    if (plan.allocations.length === 0) return;
    const sig = plan.allocations.map((a) => `${a.listingId}:${a.allocatedQty}`).sort().join("|");
    if (seenSigs.has(sig)) return;
    seenSigs.add(sig);
    options.push({ ...plan, id, labelVi, labelEn });
  };

  // Option A: Single-source if any candidate covers 100% of targetKg
  const singleCover = candidates
    .filter((c) => matchesBaseFilters(c, query) && c.stock * getUnitKg(c) >= query.targetKg)
    .sort((a, b) => a.price / getUnitKg(a) - b.price / getUnitKg(b))[0];
  if (singleCover) {
    pushUnique(
      "single-source",
      "1 nguồn trọn gói",
      "Single-source fulfillment",
      buildConsolidationPlan(candidates, query, "lowest_landed_cost", singleCover.id)
    );
  }

  // Option B: Multi-farmer lowest landed cost
  pushUnique(
    "multi-landed",
    "Gom hàng tối ưu tổng chi phí",
    "Consolidated lowest landed cost",
    buildConsolidationPlan(candidates, query, "lowest_landed_cost")
  );

  // Option C: Fewest pickup stops
  pushUnique(
    "multi-fewest-stops",
    "Gom hàng ít điểm lấy nhất",
    "Consolidated fewest pickup stops",
    buildConsolidationPlan(candidates, query, "fewest_stops")
  );

  // Option D: Lowest material price
  pushUnique(
    "multi-material",
    "Gom hàng giá nguyên liệu thấp nhất",
    "Consolidated lowest material price",
    buildConsolidationPlan(candidates, query, "lowest_material_cost")
  );

  return options.sort((a, b) => a.avgCostPerKgVnd - b.avgCostPerKgVnd).slice(0, 3);
}
