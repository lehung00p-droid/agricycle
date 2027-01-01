import { csvListingRowSchema, type CsvListingRow } from "./schemas";
import type { BulkTier } from "@/lib/pricing";

export const SUPPORTED_CSV_COLUMNS = new Set([
  "title",
  "description",
  "price",
  "unit",
  "stock",
  "region",
  "min_order_qty",
  "moisture_pct",
  "packaging_type",
  "harvest_window",
  "status",
  "bulk_tiers",
]);

export interface CsvPreviewResult {
  validRows: CsvListingRow[];
  errors: { line: number; message: string }[];
  totalRows: number;
  activeCount: number;
  hiddenCount: number;
  duplicateCount: number;
  unsupportedColumns: string[];
}

export function escapeCsvCell(value: unknown): string {
  let s = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\r\n]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function buildCsvErrorReport(errors: { line: number; message: string }[]): string {
  const rows = ["line,message", ...errors.map((e) => `${escapeCsvCell(e.line)},${escapeCsvCell(e.message)}`)];
  return rows.join("\r\n");
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      cells.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

function parseBulkTiersCell(raw: string | undefined): { ok: true; value: BulkTier[] } | { ok: false; message: string } {
  const clean = (raw ?? "").trim();
  if (!clean) return { ok: true, value: [] };
  if (clean.startsWith("[")) {
    try {
      const parsed = JSON.parse(clean) as unknown;
      if (!Array.isArray(parsed)) return { ok: false, message: "Cột bulk_tiers phải là mảng JSON hợp lệ." };
      return { ok: true, value: parsed as BulkTier[] };
    } catch {
      return { ok: false, message: "Cột bulk_tiers sai cú pháp JSON." };
    }
  }
  // Compact format: "50:1800;100:1500"
  const out: BulkTier[] = [];
  for (const part of clean.split(";")) {
    const piece = part.trim();
    if (!piece) continue;
    const [qStr, pStr] = piece.split(":").map((s) => s.trim());
    const min_qty = Number(qStr);
    const unit_price = Number(pStr);
    if (!Number.isInteger(min_qty) || !Number.isInteger(unit_price)) {
      return { ok: false, message: "Cột bulk_tiers dùng định dạng 50:1800;100:1500 hoặc JSON mảng." };
    }
    out.push({ min_qty, unit_price });
  }
  return { ok: true, value: out };
}

export function parseAndValidateListingCsv(csvText: string, maxRows = 50): CsvPreviewResult {
  const lines = csvText
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) {
    return {
      validRows: [],
      errors: [{ line: 1, message: "CSV cần dòng tiêu đề và ít nhất 1 dòng dữ liệu." }],
      totalRows: 0,
      activeCount: 0,
      hiddenCount: 0,
      duplicateCount: 0,
      unsupportedColumns: [],
    };
  }
  const headers = parseCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
  const unsupportedColumns = headers.filter((h) => h.length > 0 && !SUPPORTED_CSV_COLUMNS.has(h));
  const dataLines = lines.slice(1);
  if (dataLines.length > maxRows) {
    return {
      validRows: [],
      errors: [{ line: 1, message: `Tối đa ${maxRows} dòng mỗi lần nhập.` }],
      totalRows: dataLines.length,
      activeCount: 0,
      hiddenCount: 0,
      duplicateCount: 0,
      unsupportedColumns,
    };
  }

  const validRows: CsvListingRow[] = [];
  const errors: { line: number; message: string }[] = [];
  const seenKeys = new Set<string>();
  let duplicateCount = 0;

  if (unsupportedColumns.length > 0) {
    errors.push({
      line: 1,
      message: `Cột không được hỗ trợ: ${unsupportedColumns.join(", ")}.`,
    });
  }

  const hasStatusCol = headers.includes("status");

  dataLines.forEach((rawLine, idx) => {
    const lineNo = idx + 2;
    const cols = parseCsvLine(rawLine);
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      obj[h] = cols[i] ?? "";
    });

    const rawStatus = (obj.status ?? "").trim().toLowerCase();
    let status: "active" | "hidden" = "active";
    if (hasStatusCol && rawStatus !== "") {
      if (rawStatus !== "active" && rawStatus !== "hidden") {
        errors.push({
          line: lineNo,
          message: `Trạng thái "${obj.status}" không hợp lệ (chỉ nhận active hoặc hidden).`,
        });
        return;
      }
      status = rawStatus;
    }

    const tiersParsed = parseBulkTiersCell(obj.bulk_tiers);
    if (!tiersParsed.ok) {
      errors.push({ line: lineNo, message: tiersParsed.message });
      return;
    }

    const parsed = csvListingRowSchema.safeParse({
      title: obj.title,
      description: obj.description,
      price: obj.price,
      unit: obj.unit || "kg",
      stock: obj.stock,
      region: obj.region,
      min_order_qty: obj.min_order_qty === "" || obj.min_order_qty === undefined ? 1 : obj.min_order_qty,
      moisture_pct: obj.moisture_pct,
      packaging_type: obj.packaging_type,
      harvest_window: obj.harvest_window,
      status,
      bulk_tiers: tiersParsed.value,
    });
    if (!parsed.success) {
      errors.push({ line: lineNo, message: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" });
    } else {
      const dedupKey = `${parsed.data.title.toLowerCase()}|${(parsed.data.region ?? "").toLowerCase()}|${parsed.data.unit}`;
      if (seenKeys.has(dedupKey)) {
        duplicateCount++;
        errors.push({ line: lineNo, message: `Dòng trùng lặp trong tệp CSV ("${parsed.data.title}").` });
      } else {
        seenKeys.add(dedupKey);
        validRows.push(parsed.data);
      }
    }
  });

  const activeCount = validRows.filter((r) => r.status === "active").length;
  const hiddenCount = validRows.filter((r) => r.status === "hidden").length;

  return {
    validRows,
    errors,
    totalRows: dataLines.length,
    activeCount,
    hiddenCount,
    duplicateCount,
    unsupportedColumns,
  };
}
