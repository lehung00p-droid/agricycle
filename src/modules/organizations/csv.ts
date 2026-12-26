import { csvListingRowSchema, type CsvListingRow } from "./schemas";

export interface CsvPreviewResult {
  validRows: CsvListingRow[];
  errors: { line: number; message: string }[];
  totalRows: number;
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

export function parseAndValidateListingCsv(csvText: string, maxRows = 50): CsvPreviewResult {
  const lines = csvText
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) {
    return { validRows: [], errors: [{ line: 1, message: "CSV cần dòng tiêu đề và ít nhất 1 dòng dữ liệu." }], totalRows: 0 };
  }
  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const dataLines = lines.slice(1);
  if (dataLines.length > maxRows) {
    return { validRows: [], errors: [{ line: 1, message: `Tối đa ${maxRows} dòng mỗi lần nhập.` }], totalRows: dataLines.length };
  }

  const validRows: CsvListingRow[] = [];
  const errors: { line: number; message: string }[] = [];

  dataLines.forEach((rawLine, idx) => {
    const lineNo = idx + 2;
    const cols = parseCsvLine(rawLine);
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      obj[h] = cols[i] ?? "";
    });
    const parsed = csvListingRowSchema.safeParse({
      title: obj.title,
      description: obj.description,
      price: obj.price,
      unit: obj.unit || "kg",
      stock: obj.stock,
      region: obj.region,
      min_order_qty: obj.min_order_qty || 1,
      moisture_pct: obj.moisture_pct,
      packaging_type: obj.packaging_type,
      harvest_window: obj.harvest_window,
      status: obj.status === "hidden" ? "hidden" : "active",
    });
    if (!parsed.success) {
      errors.push({ line: lineNo, message: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" });
    } else {
      validRows.push(parsed.data);
    }
  });

  return { validRows, errors, totalRows: dataLines.length };
}
