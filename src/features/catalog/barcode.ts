/** EAN-13 / GS1 helpers. Internal codes use the GS1 restricted-circulation prefix 20–29. */

export function ean13CheckDigit(first12: string): number {
  if (!/^\d{12}$/.test(first12)) throw new Error("EAN-13 body must be 12 digits");
  const sum = first12
    .split("")
    .reduce((acc, d, i) => acc + Number(d) * (i % 2 === 0 ? 1 : 3), 0);
  return (10 - (sum % 10)) % 10;
}

export function isValidEan13(code: string): boolean {
  return /^\d{13}$/.test(code) && ean13CheckDigit(code.slice(0, 12)) === Number(code[12]);
}

export function isValidEan8(code: string): boolean {
  if (!/^\d{8}$/.test(code)) return false;
  const sum = code
    .slice(0, 7)
    .split("")
    .reduce((acc, d, i) => acc + Number(d) * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === Number(code[7]);
}

/** Random in-store EAN-13 (prefix "2"); uniqueness is enforced by the DB. */
export function generateInternalEan13(): string {
  const digits = new Uint8Array(11);
  crypto.getRandomValues(digits);
  const body = "2" + Array.from(digits, (d) => String(d % 10)).join("");
  return body + ean13CheckDigit(body);
}

export type Symbology = "ean13" | "ean8" | "upca" | "code128" | "qr" | "other";

/** Best-effort symbology detection for scanned / typed codes. */
export function detectSymbology(code: string): Symbology {
  if (isValidEan13(code)) return "ean13";
  if (isValidEan8(code)) return "ean8";
  if (/^\d{12}$/.test(code) && isValidEan13("0" + code)) return "upca";
  return "code128";
}

export function generateSku(name: string): string {
  const base = name
    .toLocaleUpperCase("tr-TR")
    .replace(/[ÇĞİÖŞÜ]/g, (c) => ({ Ç: "C", Ğ: "G", İ: "I", Ö: "O", Ş: "S", Ü: "U" })[c] ?? c)
    .replace(/[^A-Z0-9]+/g, "")
    .slice(0, 6);
  const rnd = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${base || "PRD"}-${rnd}`;
}
