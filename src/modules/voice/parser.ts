import { VIETNAM_PROVINCES, normalizeVi, resolveOfficialProvinceName } from "@/lib/vietnam-places";

export interface VoiceCategoryRef {
  id: string;
  name: string;
  slug: string;
}

export interface VoiceListingDraft {
  title: string;
  description: string;
  categoryId: string | null;
  categorySlug: string | null;
  price: number | "";
  unit: "kg" | "tấn" | "bó" | "trái" | "bao" | "thùng";
  stock: number | "";
  region: string;
  moisturePct: number | "";
  minOrderQty: number | "";
  packagingType: string;
  harvestWindow: string;
}

export interface VoiceListingParseResult {
  rawTranscript: string;
  draft: VoiceListingDraft;
  extractedFields: string[];
  missingFields: string[];
  conversionNote: string | null;
  provinceNote: string | null;
}

const BYPRODUCT_PATTERNS: { pattern: RegExp; slugs: string[]; titleLabel: string }[] = [
  { pattern: /\b(vo xoai kho|vo xoai tuoi|vo xoai)\b/, slugs: ["vo-xoai", "phu-pham-xoai", "vo-trai-cay"], titleLabel: "Vỏ xoài" },
  { pattern: /\b(hat xoai kho|hat xoai)\b/, slugs: ["hat-xoai", "phu-pham-xoai"], titleLabel: "Hạt xoài" },
  { pattern: /\b(canh tia xoai|canh xoai|la xoai|dam go xoai)\b/, slugs: ["canh-la-xoai", "phu-pham-xoai"], titleLabel: "Cành & lá xoài" },
  { pattern: /\b(ba xoai|xoai rung|xoai loai|phu pham xoai|xoai)\b/, slugs: ["ba-xoai-qua-loai", "phu-pham-xoai", "vo-trai-cay"], titleLabel: "Bã & phụ phẩm xoài" },
  { pattern: /\b(rom kho|rom cuon|rom ra|rom lua|rom)\b/, slugs: ["rom-ra", "rom"], titleLabel: "Rơm khô" },
  { pattern: /\b(ba ca phe|ba cafe|ba coffee)\b/, slugs: ["ba-ca-phe"], titleLabel: "Bã cà phê" },
  { pattern: /\b(vo ca phe|vo cafe|vo coffee)\b/, slugs: ["vo-ca-phe"], titleLabel: "Vỏ cà phê" },
  { pattern: /\b(vo trau|trau nghien|trau vien|trau)\b/, slugs: ["trau", "tran", "vo-trau"], titleLabel: "Vỏ trấu" },
  { pattern: /\b(vo dua|mun dua|xo dua)\b/, slugs: ["vo-dua"], titleLabel: "Vỏ dừa" },
  { pattern: /\b(phan chuong|phan bo|phan ga|phan heo|phan huu co)\b/, slugs: ["phan-chuong"], titleLabel: "Phân chuồng" },
  { pattern: /\b(ba mia|la mia|thai mia)\b/, slugs: ["thai-mia", "ba-mia"], titleLabel: "Bã mía" },
  { pattern: /\b(vo trai cay|vo xoai|vo thanh long|vo cam|vo buoi|vo sau rieng|phu pham trai cay)\b/, slugs: ["vo-trai-cay"], titleLabel: "Vỏ trái cây" },
];

const PACKAGING_PATTERNS: { pattern: RegExp; label: string }[] = [
  { pattern: /\b(ep kien|kien tron|cuon tron|ep bo)\b/, label: "Ép kiện" },
  { pattern: /\b(bao jumbo|tui jumbo)\b/, label: "Bao Jumbo" },
  { pattern: /\b(dong bao|bao pp|bao tai)\b/, label: "Đóng bao" },
  { pattern: /\b(dong thung)\b/, label: "Đóng thùng" },
  { pattern: /\b(xa roi|hang roi)\b/, label: "Xả rời" },
];

const HARVEST_PATTERNS: { pattern: RegExp; label: string }[] = [
  { pattern: /\b(dong xuan)\b/, label: "Vụ Đông Xuân" },
  { pattern: /\b(he thu)\b/, label: "Vụ Hè Thu" },
  { pattern: /\b(thu dong)\b/, label: "Vụ Thu Đông" },
  { pattern: /\b(vu mua)\b/, label: "Vụ Mùa" },
  { pattern: /\b(quanh nam)\b/, label: "Quanh năm" },
];

function parseViNumber(raw: string): number {
  const s = raw.trim().replace(/\s+/g, "");
  // Format like 2.000 or 1.500.000 (Vietnamese thousands dot)
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    return Number(s.replace(/\./g, ""));
  }
  // Format like 2,5 (Vietnamese decimal comma)
  if (/^\d+,\d+$/.test(s)) {
    return Number(s.replace(",", "."));
  }
  // Mixed like 1.500,5
  if (/^\d{1,3}(\.\d{3})+,\d+$/.test(s)) {
    return Number(s.replace(/\./g, "").replace(",", "."));
  }
  return Number(s.replace(/,/g, ""));
}

function normalizeUnit(token: string): VoiceListingDraft["unit"] | null {
  const u = normalizeVi(token);
  if (["tan", "t"].includes(u)) return "tấn";
  if (["kg", "ky", "ki", "kilo", "kilogram", "can"].includes(u)) return "kg";
  if (["bo"].includes(u)) return "bó";
  if (["bao"].includes(u)) return "bao";
  if (["thung"].includes(u)) return "thùng";
  if (["trai", "qua"].includes(u)) return "trái";
  return null;
}

function extractRegion(rawText: string): { region: string; provinceNote: string | null } {
  const norm = normalizeVi(rawText);

  // Build candidate matches from 34 official provinces + pre-2025 formerNames (longest first)
  const candidates: { key: string; official: string; isFormer: boolean; rawAlias: string }[] = [];
  for (const p of VIETNAM_PROVINCES) {
    const bareOfficial = p.name.replace(/^(TP\.\s*)/i, "");
    candidates.push({ key: normalizeVi(bareOfficial), official: bareOfficial, isFormer: false, rawAlias: bareOfficial });
    for (const f of p.formerNames ?? []) {
      candidates.push({ key: normalizeVi(f), official: bareOfficial, isFormer: normalizeVi(f) !== normalizeVi(bareOfficial), rawAlias: f });
    }
  }
  candidates.sort((a, b) => b.key.length - a.key.length);

  let matched: (typeof candidates)[number] | null = null;
  for (const c of candidates) {
    const re = new RegExp(`(^|[^a-z0-9])${c.key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`);
    if (re.test(norm)) {
      matched = c;
      break;
    }
  }

  // Optional commune/ward phrase before province (e.g. "tại xã Cam Lâm, Khánh Hòa")
  const communeMatch = /(?:tại|ở)\s+(xã|phường|thị trấn|đặc khu)\s+([^,.;\n]{2,40})/i.exec(rawText);
  const communePart = communeMatch ? `${communeMatch[1]} ${communeMatch[2].trim()}` : "";

  if (!matched) {
    return { region: communePart, provinceNote: null };
  }

  const official = resolveOfficialProvinceName(matched.official).replace(/^TP\.\s*/i, "");
  const region = communePart && !normalizeVi(communePart).includes(normalizeVi(official))
    ? `${communePart}, ${official}`
    : official;
  const provinceNote = matched.isFormer
    ? `Đã tự động cập nhật "${matched.rawAlias}" sang đơn vị hành chính hiện hành "${official}" (34 tỉnh/thành).`
    : null;

  return { region, provinceNote };
}

/**
 * Deterministic Vietnamese voice-transcript parser for agricultural byproduct listings.
 * Always produces an editable DRAFT for farmer confirmation — never auto-publishes.
 */
export function parseVietnameseVoiceListing(
  transcript: string,
  categories: VoiceCategoryRef[] = []
): VoiceListingParseResult {
  const raw = transcript.trim();
  const norm = normalizeVi(raw);
  const extractedFields: string[] = [];
  const missingFields: string[] = [];

  // 1. Category / material title
  let categorySlug: string | null = null;
  let categoryId: string | null = null;
  let titleLabel = "";
  for (const bp of BYPRODUCT_PATTERNS) {
    if (bp.pattern.test(norm)) {
      titleLabel = bp.titleLabel;
      const cat = categories.find((c) => bp.slugs.includes(normalizeVi(c.slug)));
      if (cat) {
        categoryId = cat.id;
        categorySlug = cat.slug;
      } else {
        categorySlug = bp.slugs[0];
      }
      extractedFields.push("material");
      break;
    }
  }
  if (!titleLabel) {
    missingFields.push("material");
  }

  // 2. Quantity + unit (e.g. "5 tấn", "2,5 tấn", "500 ký", "200 bao")
  let qtyValue: number | null = null;
  let qtyUnit: VoiceListingDraft["unit"] | null = null;
  const qtyRegex = /(?:^|[^a-z0-9])(\d{1,3}(?:\.\d{3})+|\d+(?:,\d+)?)\s*(tan|kg|ky|ki|kilo|kilogram|can|bao|bo|thung|trai|qua)(?![a-z0-9])/g;
  let qm: RegExpExecArray | null;
  while ((qm = qtyRegex.exec(norm)) !== null) {
    const before = norm.slice(Math.max(0, qm.index - 18), qm.index);
    // Skip matches that are clearly price units or MOQ thresholds
    if (/(dong|vnd|nghin|ngan|trieu|gia|ban|toi thieu|moq|moi|mot|\/)$/.test(before.trim())) {
      continue;
    }
    const parsedNum = parseViNumber(qm[1]);
    const parsedUnit = normalizeUnit(qm[2]);
    if (Number.isFinite(parsedNum) && parsedNum > 0 && parsedUnit) {
      qtyValue = parsedNum;
      qtyUnit = parsedUnit;
      break;
    }
  }

  // 3. Price + price unit (e.g. "2.000 đồng một ký", "1,5 triệu một tấn", "2k/kg", "15 nghìn/bao")
  let priceValue: number | null = null;
  let priceUnit: VoiceListingDraft["unit"] | null = null;
  const priceMatch =
    /(\d{1,3}(?:\.\d{3})+|\d+(?:,\d+)?)\s*(trieu|tr|nghin|ngan|k|dong|d|vnd)?\s*(?:\/|mot|1|moi)\s*(tan|kg|ky|ki|kilo|bao|bo|thung|trai|qua)(?![a-z0-9])/.exec(
      norm
    );
  if (priceMatch) {
    let base = parseViNumber(priceMatch[1]);
    const mult = priceMatch[2] ?? "";
    if (mult === "trieu" || mult === "tr") base *= 1_000_000;
    else if (mult === "nghin" || mult === "ngan" || mult === "k") base *= 1_000;
    if (Number.isFinite(base) && base > 0) {
      priceValue = Math.round(base);
      priceUnit = normalizeUnit(priceMatch[3]);
    }
  } else {
    const fallbackPrice = /(?:gia|ban)\s+(\d{1,3}(?:\.\d{3})+|\d+(?:,\d+)?)\s*(trieu|tr|nghin|ngan|k|dong|d|vnd)(?![a-z0-9])/.exec(norm);
    if (fallbackPrice) {
      let base = parseViNumber(fallbackPrice[1]);
      const mult = fallbackPrice[2];
      if (mult === "trieu" || mult === "tr") base *= 1_000_000;
      else if (mult === "nghin" || mult === "ngan" || mult === "k") base *= 1_000;
      if (Number.isFinite(base) && base > 0) {
        priceValue = Math.round(base);
      }
    }
  }

  // Harmonize stock unit & price unit (e.g. "5 tấn" + "2.000 đồng một ký" -> 5000 kg @ 2000 đ/kg)
  let conversionNote: string | null = null;
  let finalUnit: VoiceListingDraft["unit"] = qtyUnit ?? priceUnit ?? "kg";
  let finalStock: number | "" = qtyValue !== null ? Math.round(qtyValue) : "";

  if (qtyValue !== null && qtyUnit === "tấn" && priceUnit === "kg") {
    finalUnit = "kg";
    finalStock = Math.round(qtyValue * 1000);
    conversionNote = `Đã quy đổi ${qtyValue} tấn = ${finalStock.toLocaleString("vi-VN")} kg để khớp đơn giá theo kg.`;
  } else if (qtyValue !== null && qtyUnit === "kg" && priceUnit === "tấn" && priceValue !== null) {
    finalUnit = "kg";
    priceValue = Math.max(1, Math.round(priceValue / 1000));
    conversionNote = `Đã quy đổi đơn giá theo tấn sang ${priceValue.toLocaleString("vi-VN")} đ/kg để khớp số lượng theo kg.`;
  } else if (qtyValue !== null && qtyUnit === "tấn" && !Number.isInteger(qtyValue)) {
    finalUnit = "kg";
    finalStock = Math.round(qtyValue * 1000);
    conversionNote = `Đã quy đổi ${qtyValue} tấn = ${finalStock.toLocaleString("vi-VN")} kg.`;
  }

  if (finalStock !== "") extractedFields.push("stock");
  else missingFields.push("stock");

  if (priceValue !== null) extractedFields.push("price");
  else missingFields.push("price");

  // 4. Region (34 official Vietnam provinces + former-name mapping)
  const { region, provinceNote } = extractRegion(raw);
  if (region) extractedFields.push("region");
  else missingFields.push("region");

  // 5. Optional B2B specs
  let moisturePct: number | "" = "";
  const moistMatch = /do am\s*(\d+(?:[.,]\d+)?)\s*%?/.exec(norm);
  if (moistMatch) {
    const m = parseViNumber(moistMatch[1]);
    if (Number.isFinite(m) && m >= 0 && m <= 100) {
      moisturePct = m;
      extractedFields.push("moisturePct");
    }
  }

  let minOrderQty: number | "" = "";
  const moqMatch = /(?:toi thieu|moq|it nhat)\s*(\d{1,3}(?:\.\d{3})+|\d+)\s*(tan|kg|ky|ki|bao|bo|thung|trai)?/.exec(norm);
  if (moqMatch) {
    let q = parseViNumber(moqMatch[1]);
    const u = moqMatch[2] ? normalizeUnit(moqMatch[2]) : null;
    if (u === "tấn" && finalUnit === "kg") q *= 1000;
    if (Number.isFinite(q) && q >= 1) {
      minOrderQty = Math.min(100_000, Math.round(q));
      extractedFields.push("minOrderQty");
    }
  }

  let packagingType = "";
  for (const pk of PACKAGING_PATTERNS) {
    if (pk.pattern.test(norm)) {
      packagingType = pk.label;
      extractedFields.push("packagingType");
      break;
    }
  }

  let harvestWindow = "";
  for (const hw of HARVEST_PATTERNS) {
    if (hw.pattern.test(norm)) {
      harvestWindow = hw.label;
      extractedFields.push("harvestWindow");
      break;
    }
  }
  if (!harvestWindow) {
    const monthMatch = /thang\s*(\d{1,2})(?:\s*(?:-|–|den)\s*(\d{1,2}))?/.exec(norm);
    if (monthMatch) {
      const m1 = Number(monthMatch[1]);
      const m2 = monthMatch[2] ? Number(monthMatch[2]) : null;
      if (m1 >= 1 && m1 <= 12) {
        harvestWindow = m2 && m2 >= 1 && m2 <= 12 ? `Tháng ${m1}–${m2}` : `Tháng ${m1}`;
        extractedFields.push("harvestWindow");
      }
    }
  }

  const title = titleLabel
    ? [titleLabel, packagingType || "", region ? `tại ${region}` : ""].filter(Boolean).join(" ").slice(0, 150)
    : raw.slice(0, 80);

  return {
    rawTranscript: raw,
    draft: {
      title,
      description: raw,
      categoryId,
      categorySlug,
      price: priceValue ?? "",
      unit: finalUnit,
      stock: finalStock,
      region,
      moisturePct,
      minOrderQty,
      packagingType,
      harvestWindow,
    },
    extractedFields,
    missingFields,
    conversionNote,
    provinceNote,
  };
}
