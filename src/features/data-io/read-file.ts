/** Reads the first sheet of a CSV or XLSX file in the browser. Libraries load on demand. */

export type Sheet = { headers: string[]; rows: unknown[][] };

export const MAX_FILE_BYTES = 10 * 1024 * 1024;

/** Turkish Excel saves CSV as Windows-1254; fall back when UTF-8 decoding fails. */
async function decodeText(file: File) {
  const buf = await file.arrayBuffer();
  const utf8 = new TextDecoder("utf-8").decode(buf);
  return utf8.includes("�") ? new TextDecoder("windows-1254").decode(buf) : utf8;
}

function cellValue(v: unknown): unknown {
  if (v === null || v === undefined) return null;
  if (v instanceof Date || typeof v !== "object") return v;
  const o = v as Record<string, unknown>;
  if ("result" in o) return cellValue(o.result); // formula
  if (Array.isArray(o.richText)) return (o.richText as { text: string }[]).map((r) => r.text).join("");
  if ("text" in o) return cellValue(o.text); // hyperlink
  if ("error" in o) return null;
  return String(v);
}

export async function readSheet(file: File): Promise<Sheet> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".xlsx")) {
    const { default: ExcelJS } = await import("exceljs");
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await file.arrayBuffer());
    const ws = wb.worksheets[0];
    if (!ws) return { headers: [], rows: [] };
    const all: unknown[][] = [];
    ws.eachRow({ includeEmpty: false }, (row) => {
      const values = (row.values as unknown[]).slice(1).map(cellValue); // exceljs rows are 1-based
      all.push(values);
    });
    const [head = [], ...rest] = all;
    return { headers: head.map((h) => String(h ?? "").trim()), rows: rest };
  }
  if (name.endsWith(".csv") || name.endsWith(".txt")) {
    const Papa = (await import("papaparse")).default;
    const text = (await decodeText(file)).replace(/^﻿/, "");
    const res = Papa.parse<string[]>(text, { skipEmptyLines: "greedy" });
    const [head = [], ...rest] = res.data;
    return { headers: head.map((h) => h.trim()), rows: rest };
  }
  throw new Error("unsupported");
}
