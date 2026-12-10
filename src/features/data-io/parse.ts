/** Spreadsheet cell normalization shared by the importer (client) and its tests. */

/**
 * Parses numbers written in Turkish or English style: "1.234,56", "1,234.56", "12,5", "12.5", "1.000".
 * Returns null for blanks and undefined when the text is not a number.
 */
export function parseNumber(raw: unknown): number | null | undefined {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : undefined;
  let s = String(raw).trim().replace(/\s| |₺|TL|%/gi, "");
  if (s === "") return null;
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma >= 0 && lastDot >= 0) {
    // The later separator is the decimal one.
    s = lastComma > lastDot ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (lastComma >= 0) {
    s = /^-?\d{1,3}(,\d{3})+$/.test(s) && s.split(",").length > 2 ? s.replace(/,/g, "") : s.replace(",", ".");
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, ""); // "1.000" → thousands separator (Turkish style)
  }
  if (!/^-?\d+(\.\d+)?$/.test(s)) return undefined;
  return Number(s);
}

const TRUE = new Set(["1", "true", "yes", "y", "evet", "e", "x", "var", "✓"]);
const FALSE = new Set(["0", "false", "no", "n", "hayır", "hayir", "h", "yok", ""]);

/** Parses yes/no cells; null for blank, undefined when unrecognized. */
export function parseBool(raw: unknown): boolean | null | undefined {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "boolean") return raw;
  const s = String(raw).trim().toLocaleLowerCase("tr-TR");
  if (s === "") return null;
  if (TRUE.has(s)) return true;
  if (FALSE.has(s)) return false;
  return undefined;
}

/** Parses YYYY-MM-DD, DD.MM.YYYY, DD/MM/YYYY or a Date into an ISO date; null blank, undefined invalid. */
export function parseDate(raw: unknown): string | null | undefined {
  if (raw === null || raw === undefined) return null;
  if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? undefined : raw.toISOString().slice(0, 10);
  const s = String(raw).trim();
  if (s === "") return null;
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return valid(m[1], m[2], m[3]);
  m = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(s);
  if (m) return valid(m[3], m[2].padStart(2, "0"), m[1].padStart(2, "0"));
  return undefined;
}

function valid(y: string, mo: string, d: string) {
  const iso = `${y}-${mo}-${d}`;
  const dt = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(dt.getTime()) && dt.toISOString().slice(0, 10) === iso ? iso : undefined;
}

/** Normalizes a header for matching: lower case, Turkish letters folded, punctuation removed. */
export function headerKey(raw: unknown) {
  return String(raw ?? "")
    .trim()
    .toLocaleLowerCase("tr-TR")
    .replace(/ı/g, "i").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ş/g, "s").replace(/ö/g, "o").replace(/ç/g, "c")
    .replace(/[^a-z0-9]+/g, "");
}
