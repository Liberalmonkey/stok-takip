import type { Column, ImportKind } from "@/features/reports/datasets";
import { REQUIRED_COLUMNS } from "@/features/reports/datasets";
import { headerKey, parseBool, parseDate, parseNumber } from "./parse";
import type { Sheet } from "./read-file";

export type ImportRow = Record<string, string | number | boolean | null>;
/** column key → accepted header spellings (already folded with headerKey). */
export type HeaderAliases = Record<string, string[]>;
/** column key → folded label/code → stored code (e.g. "stoklu" → "stocked"). */
export type EnumAliases = Record<string, Record<string, string>>;
export type CellError = { line: number; field: string; code: string };

export type Mapping = { index: Record<string, number>; ignored: string[]; missing: string[] };

export function mapHeaders(headers: string[], columns: Column[], aliases: HeaderAliases, kind: ImportKind): Mapping {
  const index: Record<string, number> = {};
  const ignored: string[] = [];
  headers.forEach((h, i) => {
    const k = headerKey(h);
    const col = columns.find((c) => !(c.key in index) && (aliases[c.key] ?? [headerKey(c.key)]).includes(k));
    if (col) index[col.key] = i;
    else if (h.trim()) ignored.push(h);
  });
  const missing = REQUIRED_COLUMNS[kind].filter((k) => !(k in index));
  return { index, ignored, missing };
}

/**
 * Turns sheet rows into typed JSON rows for the import RPC.
 * Unparseable numbers are sent as text (the server reports them); unparseable booleans, dates and
 * enum values are reported here because the server cannot cast them. Blank rows are skipped.
 * `lines` maps each output row to its 1-based spreadsheet line (header = line 1).
 */
export function normalizeRows(sheet: Sheet, columns: Column[], mapping: Mapping, enums: EnumAliases) {
  const rows: ImportRow[] = [];
  const lines: number[] = [];
  const errors: CellError[] = [];
  sheet.rows.forEach((raw, i) => {
    const line = i + 2;
    if (raw.every((v) => v === null || v === undefined || String(v).trim() === "")) return;
    const row: ImportRow = {};
    for (const col of columns) {
      const idx = mapping.index[col.key];
      if (idx === undefined) continue;
      const v = raw[idx] ?? null;
      switch (col.type) {
        case "money": case "qty": case "num": case "int": case "pct": {
          const n = parseNumber(v);
          if (n === undefined || (col.type === "int" && n !== null && !Number.isInteger(n))) {
            if (col.type === "int") errors.push({ line, field: col.key, code: "invalid_number" });
            row[col.key] = String(v);
          } else row[col.key] = n;
          break;
        }
        case "bool": {
          const b = parseBool(v);
          if (b === undefined) errors.push({ line, field: col.key, code: "invalid_value" });
          row[col.key] = b ?? null;
          break;
        }
        case "date": {
          const d = parseDate(v);
          if (d === undefined) errors.push({ line, field: col.key, code: "invalid_date" });
          row[col.key] = d ?? null;
          break;
        }
        default: {
          let s = v instanceof Date ? v.toISOString().slice(0, 10) : v === null ? "" : String(v).trim();
          if (col.key === "category") s = s.replaceAll("›", ">");
          if (enums[col.key] && s) {
            const code = enums[col.key][headerKey(s)];
            if (!code) errors.push({ line, field: col.key, code: "invalid_value" });
            s = code ?? s;
          }
          if (col.key === "currency") s = s.toUpperCase();
          row[col.key] = s === "" ? null : s;
        }
      }
    }
    rows.push(row);
    lines.push(line);
  });
  return { rows, lines, errors };
}
