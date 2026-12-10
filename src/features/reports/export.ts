import "server-only";
import type { Column, Row } from "./datasets";

export type ExportFormat = "csv" | "xlsx";
type Labels = { header: (c: Column) => string; yes: string; no: string };

/** Local wall-clock parts of an instant in a time zone, as a UTC Date (what Excel displays as-is). */
function localWallClock(value: string, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  }).formatToParts(new Date(value));
  const g = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return new Date(Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute")));
}

const NUMERIC = new Set(["qty", "money", "pct", "int", "num"]);

function csvCell(col: Column, v: Row[string], labels: Labels, timeZone: string): string {
  if (v === null || v === undefined || v === "") return "";
  let s: string;
  if (col.type === "bool") s = v === true ? labels.yes : labels.no;
  else if (NUMERIC.has(col.type)) s = String(Number(v)).replace(".", ","); // Turkish Excel: decimal comma
  else if (col.type === "datetime") s = localWallClock(String(v), timeZone).toISOString().slice(0, 16).replace("T", " ");
  else if (col.type === "date") s = String(v).slice(0, 10);
  else s = String(v);
  // Neutralize spreadsheet formula injection and quote.
  if (/^[=+\-@\t\r]/.test(s) && !NUMERIC.has(col.type)) s = `'${s}`;
  return /[";\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

export function toCsv(columns: Column[], rows: Row[], labels: Labels, timeZone: string) {
  const lines = [columns.map((c) => csvCell({ ...c, type: "text" }, labels.header(c), labels, timeZone)).join(";")];
  for (const r of rows) lines.push(columns.map((c) => csvCell(c, r[c.key], labels, timeZone)).join(";"));
  return `﻿${lines.join("\r\n")}\r\n`;
}

const NUM_FMT: Partial<Record<Column["type"], string>> = {
  money: "#,##0.00", qty: "#,##0.####", num: "#,##0.##", int: "0", pct: '0.0" %"',
  date: "dd.mm.yyyy", datetime: "dd.mm.yyyy hh:mm",
};

export async function toXlsx(columns: Column[], rows: Row[], labels: Labels, timeZone: string, sheetName: string) {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  wb.created = new Date();
  const ws = wb.addWorksheet(sheetName.slice(0, 31), { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = columns.map((c) => ({
    header: labels.header(c),
    key: c.key,
    width: Math.min(Math.max(labels.header(c).length + 2, c.type === "text" ? 24 : 14), 48),
    style: NUM_FMT[c.type] ? { numFmt: NUM_FMT[c.type] } : {},
  }));
  ws.getRow(1).font = { bold: true };
  for (const r of rows) {
    ws.addRow(Object.fromEntries(columns.map((c) => {
      const v = r[c.key];
      if (v === null || v === undefined || v === "") return [c.key, null];
      if (c.type === "bool") return [c.key, v === true ? labels.yes : labels.no];
      if (NUMERIC.has(c.type)) return [c.key, Number(v)];
      if (c.type === "datetime") return [c.key, localWallClock(String(v), timeZone)];
      if (c.type === "date") return [c.key, new Date(`${String(v).slice(0, 10)}T00:00:00Z`)];
      return [c.key, String(v)];
    })));
  }
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
  return Buffer.from(await wb.xlsx.writeBuffer());
}
