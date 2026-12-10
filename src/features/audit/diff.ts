/** Field-level diff for audit rows; skips bookkeeping columns. */
const SKIP = new Set(["updated_at", "created_at", "org_id", "id", "search_text"]);
const LABEL_KEYS = ["number", "name", "sku", "code", "barcode", "key", "email", "lot_no"];

type Obj = Record<string, unknown>;
const asObj = (v: unknown): Obj | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : null);

export type Change = { field: string; before: unknown; after: unknown };

export function auditChanges(oldData: unknown, newData: unknown): Change[] {
  const a = asObj(oldData) ?? {};
  const b = asObj(newData) ?? {};
  const fields = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((f) => !SKIP.has(f));
  return fields
    .filter((f) => JSON.stringify(a[f] ?? null) !== JSON.stringify(b[f] ?? null))
    .map((f) => ({ field: f, before: a[f] ?? null, after: b[f] ?? null }));
}

/** Human handle for the record (document number, name, SKU…). */
export function auditLabel(oldData: unknown, newData: unknown): string | null {
  const row = asObj(newData) ?? asObj(oldData);
  if (!row) return null;
  for (const k of LABEL_KEYS) if (typeof row[k] === "string" && row[k]) return row[k] as string;
  return null;
}

export function showValue(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}
