export interface CarbonMethodology {
  version_code: string;
  title: string;
  source_reference: string;
  assumptions: string;
  is_verified_standard: boolean;
  effective_from: string;
}

export interface CarbonMonthlyPoint {
  month: string;
  co2e_kg: number;
  mass_kg: number;
  items: number;
}

export interface CarbonCategoryRow {
  category_name: string;
  factor_kg_per_kg: number;
  mass_kg: number;
  co2e_kg: number;
}

export interface CarbonAdjustmentRow {
  id: string;
  delta_co2e_kg: number;
  transport_emissions_kg: number;
  processing_emissions_kg: number;
  reason: string;
  evidence_ref: string | null;
  created_at: string;
}

export interface CarbonAnalyticsPayload {
  scope: "platform" | "me" | "organization";
  months: number;
  period_start: string;
  period_end: string;
  summary: {
    total_co2e_kg: number;
    gross_co2e_kg?: number;
    recovered_mass_kg: number;
    eligible_mass_kg?: number;
    completed_items: number;
    active_batches: number;
    transport_emissions_kg?: number;
    transport_covered_items?: number;
    processing_emissions_kg?: number;
    adjustment_co2e_kg?: number;
    net_co2e_kg?: number;
    evidence_items_count?: number;
  };
  monthly_series: CarbonMonthlyPoint[];
  by_category: CarbonCategoryRow[];
  adjustments?: CarbonAdjustmentRow[];
  methodology: CarbonMethodology | null;
}

/**
 * RFC-4180 CSV escaping with spreadsheet formula-injection neutralization
 * (prefixes leading =, +, -, @, tab, CR with a single quote).
 */
export function csvCell(value: string | number | boolean | null | undefined): string {
  const raw = value == null ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function safeSpreadsheetText(value: string | number | boolean | null | undefined): string {
  const raw = value == null ? "" : String(value);
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return xmlEscape(neutralized);
}

export type CarbonNetStatus = "complete" | "insufficient_transport_data" | "no_completed_items";

export interface CarbonAccountingBreakdown {
  eligibleMassKg: number;
  grossCo2eKg: number;
  transportEmissionsKg: number;
  transportCoveredItems: number;
  completedItems: number;
  processingEmissionsKg: number;
  adjustmentCo2eKg: number;
  netStatus: CarbonNetStatus;
  /** Numeric net CO2e ONLY when all completed items have transport coverage; null otherwise. */
  netCo2eKg: number | null;
  evidenceItemsCount: number;
}

export function computeCarbonAccounting(analytics: CarbonAnalyticsPayload): CarbonAccountingBreakdown {
  const grossCo2eKg = Number(analytics.summary.gross_co2e_kg ?? analytics.summary.total_co2e_kg);
  const transportEmissionsKg = Number(analytics.summary.transport_emissions_kg ?? 0);
  const processingEmissionsKg = Number(analytics.summary.processing_emissions_kg ?? 0);
  const adjustmentCo2eKg = Number(analytics.summary.adjustment_co2e_kg ?? 0);
  const eligibleMassKg = Number(analytics.summary.eligible_mass_kg ?? analytics.summary.recovered_mass_kg);
  const completedItems = Number(analytics.summary.completed_items ?? 0);
  const transportCoveredItems = Number(analytics.summary.transport_covered_items ?? 0);
  const evidenceItemsCount = Number(analytics.summary.evidence_items_count ?? 0);

  const netStatus: CarbonNetStatus =
    completedItems <= 0
      ? "no_completed_items"
      : transportCoveredItems >= completedItems
        ? "complete"
        : "insufficient_transport_data";

  const rawNet = Number(
    analytics.summary.net_co2e_kg ??
      grossCo2eKg + adjustmentCo2eKg - transportEmissionsKg - processingEmissionsKg
  );

  return {
    eligibleMassKg,
    grossCo2eKg,
    transportEmissionsKg,
    transportCoveredItems,
    completedItems,
    processingEmissionsKg,
    adjustmentCo2eKg,
    netStatus,
    netCo2eKg: netStatus === "complete" ? rawNet : null,
    evidenceItemsCount,
  };
}

export function buildEsgJsonReport(analytics: CarbonAnalyticsPayload, exportedAt = new Date().toISOString()) {
  const acct = computeCarbonAccounting(analytics);

  return {
    schema: "agricycle.esg.carbon.v1",
    exported_at: exportedAt,
    verified_carbon_credit: false,
    disclaimer:
      "Internal reference estimate based on AgriCycle methodology baseline. Not a certified carbon credit or third-party assured GHG inventory.",
    limitations:
      "CO2e giảm phát thải ước tính. Phát thải vận chuyển chỉ tính cho hạng mục hoàn thành có cự ly vận đơn đã lưu (hệ số tham khảo 0,12 kg CO2e/tấn-km). Chỉ hiển thị phát thải ròng khi đủ dữ liệu vận chuyển cho toàn bộ hạng mục hoàn thành.",
    accounting_breakdown: {
      eligible_mass_kg: acct.eligibleMassKg,
      gross_co2e_kg: acct.grossCo2eKg,
      transport_emissions_kg: acct.transportEmissionsKg,
      transport_covered_items: acct.transportCoveredItems,
      completed_items: acct.completedItems,
      processing_emissions_kg: acct.processingEmissionsKg,
      adjustment_co2e_kg: acct.adjustmentCo2eKg,
      net_status: acct.netStatus,
      net_co2e_kg: acct.netCo2eKg,
      evidence_items_count: acct.evidenceItemsCount,
    },
    ...analytics,
  };
}

export function buildEsgCsvReport(analytics: CarbonAnalyticsPayload, exportedAt = new Date().toISOString()): string {
  const acct = computeCarbonAccounting(analytics);

  const lines: string[] = [
    ["section", "label", "period_or_factor", "mass_kg", "co2e_kg", "items", "notes"].map(csvCell).join(","),
    [
      "meta",
      "schema",
      "agricycle.esg.carbon.v1",
      "",
      "",
      "",
      `exported_at=${exportedAt};verified_carbon_credit=false`,
    ].map(csvCell).join(","),
    [
      "meta",
      "methodology",
      analytics.methodology?.version_code ?? "unknown",
      "",
      "",
      "",
      analytics.methodology?.title ?? "Unverified internal reference",
    ].map(csvCell).join(","),
    [
      "summary",
      analytics.scope,
      `${analytics.period_start}..${analytics.period_end}`,
      acct.eligibleMassKg,
      acct.grossCo2eKg,
      acct.completedItems,
      `active_batches=${analytics.summary.active_batches};transport_kg=${acct.transportEmissionsKg};transport_covered=${acct.transportCoveredItems}/${acct.completedItems};processing_kg=${acct.processingEmissionsKg};adj_kg=${acct.adjustmentCo2eKg};net_status=${acct.netStatus};net_co2e_kg=${acct.netCo2eKg ?? "insufficient_transport_data"};evidence_items=${acct.evidenceItemsCount}`,
    ].map(csvCell).join(","),
  ];

  for (const m of analytics.monthly_series) {
    lines.push(
      ["monthly", m.month, m.month, Number(m.mass_kg), Number(m.co2e_kg), Number(m.items), ""].map(csvCell).join(",")
    );
  }
  for (const c of analytics.by_category) {
    lines.push(
      ["category", c.category_name, Number(c.factor_kg_per_kg), Number(c.mass_kg), Number(c.co2e_kg), "", ""].map(csvCell).join(",")
    );
  }
  for (const a of analytics.adjustments ?? []) {
    lines.push(
      ["adjustment", a.reason, a.created_at, "", Number(a.delta_co2e_kg), "", `transport=${a.transport_emissions_kg};processing=${a.processing_emissions_kg};ref=${a.evidence_ref ?? ""}`].map(csvCell).join(",")
    );
  }

  return lines.join("\r\n") + "\r\n";
}

function sheetRow(cells: (string | number | boolean | null | undefined)[]): string {
  const xmlCells = cells.map((val) => {
    if (typeof val === "number" && Number.isFinite(val)) {
      return `<Cell><Data ss:Type="Number">${val}</Data></Cell>`;
    }
    return `<Cell><Data ss:Type="String">${safeSpreadsheetText(val)}</Data></Cell>`;
  });
  return `<Row>${xmlCells.join("")}</Row>`;
}

/**
 * Pure-TS Excel 2003 SpreadsheetML (.xls) generator with 4 structured worksheets.
 * Zero extra dependencies; escapes XML entities AND neutralizes spreadsheet formula injection.
 */
export function buildEsgExcelXmlReport(
  analytics: CarbonAnalyticsPayload,
  exportedAt = new Date().toISOString()
): string {
  const acct = computeCarbonAccounting(analytics);

  const summaryRows = [
    sheetRow(["Chi tieu", "Gia tri", "Ghi chu"]),
    sheetRow(["Schema", "agricycle.esg.carbon.v1", ""]),
    sheetRow(["Ngay xuat", exportedAt, ""]),
    sheetRow(["Pham vi", analytics.scope, `${analytics.period_start} -> ${analytics.period_end}`]),
    sheetRow(["Phien ban phuong phap", analytics.methodology?.version_code ?? "unknown", analytics.methodology?.title ?? ""]),
    sheetRow(["Tin chi carbon da kiem dinh", "false", "CO2e giam phat thai uoc tinh - KHONG phai tin chi da kiem dinh"]),
    sheetRow(["Khoi luong du dieu kien (kg)", acct.eligibleMassKg, ""]),
    sheetRow(["CO2e gop uoc tinh (kg)", acct.grossCo2eKg, ""]),
    sheetRow([
      "Phat thai van chuyen uoc tinh (kg)",
      acct.transportEmissionsKg,
      `covered_items=${acct.transportCoveredItems}/${acct.completedItems}`,
    ]),
    sheetRow(["Phat thai xu ly (kg)", acct.processingEmissionsKg, ""]),
    sheetRow(["Dieu chinh CO2e (kg)", acct.adjustmentCo2eKg, ""]),
    sheetRow([
      "CO2e rong uoc tinh (kg)",
      acct.netCo2eKg !== null ? acct.netCo2eKg : "Chua du du lieu tinh phat thai rong",
      `net_status=${acct.netStatus};covered_items=${acct.transportCoveredItems}/${acct.completedItems}`,
    ]),
    sheetRow(["Hang muc co bang chung giao nhan", acct.evidenceItemsCount, ""]),
    sheetRow(["Lo nguyen lieu truy xuat", Number(analytics.summary.active_batches), ""]),
  ];

  const catRows = [
    sheetRow(["Danh muc", "He so (kg CO2e/kg)", "Khoi luong (kg)", "CO2e uoc tinh (kg)"]),
    ...analytics.by_category.map((c) =>
      sheetRow([c.category_name, Number(c.factor_kg_per_kg), Number(c.mass_kg), Number(c.co2e_kg)])
    ),
  ];

  const monthlyRows = [
    sheetRow(["Thang", "Khoi luong (kg)", "CO2e uoc tinh (kg)", "So hang muc"]),
    ...analytics.monthly_series.map((m) =>
      sheetRow([m.month, Number(m.mass_kg), Number(m.co2e_kg), Number(m.items)])
    ),
  ];

  const methodRows = [
    sheetRow(["Muc", "Noi dung"]),
    sheetRow(["Phien ban", analytics.methodology?.version_code ?? "unknown"]),
    sheetRow(["Nguon he so", analytics.methodology?.source_reference ?? ""]),
    sheetRow(["Gia dinh & gioi han", analytics.methodology?.assumptions ?? "Estimate only"]),
    sheetRow(["Phat thai van chuyen", "Chi tinh cho hang muc hoan thanh co cu ly van don da luu (he so tham khao 0,12 kg CO2e/tan-km)."]),
    sheetRow(["", ""]),
    sheetRow(["Dieu chinh (Thoi gian)", "Delta CO2e / Van chuyen / Xu ly / Ly do / Bang chung"]),
    ...(analytics.adjustments ?? []).map((a) =>
      sheetRow([
        a.created_at,
        `${a.delta_co2e_kg} / ${a.transport_emissions_kg} / ${a.processing_emissions_kg} / ${a.reason} / ${a.evidence_ref ?? ""}`,
      ])
    ),
  ];

  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Worksheet ss:Name="Tong_quan"><Table>${summaryRows.join("")}</Table></Worksheet>
  <Worksheet ss:Name="Theo_danh_muc"><Table>${catRows.join("")}</Table></Worksheet>
  <Worksheet ss:Name="Chuoi_12_thang"><Table>${monthlyRows.join("")}</Table></Worksheet>
  <Worksheet ss:Name="Phuong_phap_va_dieu_chinh"><Table>${methodRows.join("")}</Table></Worksheet>
</Workbook>`;
}

export interface ReproduceItemCarbonInput {
  eligibleMassKg: number;
  factorKgPerKg: number;
  factorVersion: string;
  transportEmissionsKg?: number | null;
  processingEmissionsKg?: number | null;
  hasTransportEvidence: boolean;
}

export interface ReproduceItemCarbonResult {
  grossCo2eKg: number;
  transportEmissionsKg: number | null;
  processingEmissionsKg: number;
  netCo2eKg: number | null;
  netStatus: "complete" | "insufficient_transport_data";
  factorVersion: string;
  verifiedCarbonCredit: false;
  isoAssured: false;
}

/**
 * Reproducible single-item carbon calculation.
 * Never treats missing transport evidence as 0 — returns netCo2eKg = null.
 */
export function reproduceItemCarbonCalculation(
  input: ReproduceItemCarbonInput
): ReproduceItemCarbonResult {
  const mass = Number.isFinite(input.eligibleMassKg) && input.eligibleMassKg > 0 ? input.eligibleMassKg : 0;
  const factor = Number.isFinite(input.factorKgPerKg) && input.factorKgPerKg >= 0 ? input.factorKgPerKg : 0;
  const grossCo2eKg = Math.round(mass * factor * 100) / 100;
  const processingEmissionsKg =
    typeof input.processingEmissionsKg === "number" && Number.isFinite(input.processingEmissionsKg) && input.processingEmissionsKg > 0
      ? Math.round(input.processingEmissionsKg * 100) / 100
      : 0;

  if (!input.hasTransportEvidence || input.transportEmissionsKg === null || input.transportEmissionsKg === undefined) {
    return {
      grossCo2eKg,
      transportEmissionsKg: null,
      processingEmissionsKg,
      netCo2eKg: null,
      netStatus: "insufficient_transport_data",
      factorVersion: input.factorVersion,
      verifiedCarbonCredit: false,
      isoAssured: false,
    };
  }

  const transportEmissionsKg = Math.round(Math.max(0, input.transportEmissionsKg) * 100) / 100;
  const netCo2eKg = Math.round((grossCo2eKg - transportEmissionsKg - processingEmissionsKg) * 100) / 100;

  return {
    grossCo2eKg,
    transportEmissionsKg,
    processingEmissionsKg,
    netCo2eKg,
    netStatus: "complete",
    factorVersion: input.factorVersion,
    verifiedCarbonCredit: false,
    isoAssured: false,
  };
}

export interface EsgEvidenceSummary {
  id: string;
  evidenceType: string;
  verificationStatus: string;
  version: number;
  verifiedMassKg: number | null;
  verifiedDistanceKm: number | null;
}

export function buildEsgAuditBundle(
  analytics: CarbonAnalyticsPayload,
  evidences: EsgEvidenceSummary[],
  exportedAt = new Date().toISOString()
) {
  return {
    schema: "agricycle.esg.audit-bundle.v1",
    exported_at: exportedAt,
    verified_carbon_credit: false,
    iso_assured: false,
    report: buildEsgJsonReport(analytics, exportedAt),
    evidences,
  };
}
