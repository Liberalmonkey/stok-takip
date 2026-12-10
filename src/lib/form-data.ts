import { z } from "zod";

const NONE = "__none__";

/** FormData → plain object; empty strings and the select "none" sentinel become null. */
export function readForm(fd: FormData): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const [k, v] of fd.entries()) {
    if (typeof v !== "string") continue;
    const s = v.trim();
    out[k] = s === "" || s === NONE ? null : s;
  }
  return out;
}

export const zUuid = z.uuid();
export const zOptUuid = z.uuid().nullable().optional().transform((v) => v ?? null);
// Unchecked switches are absent from FormData, so the key must be optional.
export const zBool = z
  .union([z.literal("on"), z.literal("true"), z.literal("false"), z.null()])
  .optional()
  .transform((v) => v === "on" || v === "true");
export const zNum = (min = 0) =>
  z
    .union([z.string(), z.null(), z.undefined()])
    .transform((v) => (v == null ? 0 : Number(v.replace(",", "."))))
    .pipe(z.number().min(min).finite());
