const r4 = (n: number) => Math.round(n * 10000) / 10000;

/** Mirrors the generated line_net / line_tax columns (rounded to 4 decimals). */
export function lineAmounts(qty: number, unitPrice: number, discountPct: number, taxRate: number) {
  const safe = (n: number) => (Number.isFinite(n) ? n : 0);
  const base = safe(qty) * safe(unitPrice) * (1 - safe(discountPct) / 100);
  return { net: r4(base), tax: r4((base * safe(taxRate)) / 100) };
}
