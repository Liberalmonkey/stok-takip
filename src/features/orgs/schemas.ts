import { z } from "zod";

export const INDUSTRY_PRESETS = [
  "general", "retail", "wholesale", "ecommerce", "manufacturing",
  "warehouse_3pl", "service_parts", "food_pharma",
] as const;

export const CURRENCIES = ["TRY", "USD", "EUR", "GBP"] as const;

export const createOrgSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$/),
  industry: z.enum(INDUSTRY_PRESETS),
  currency: z.enum(CURRENCIES),
});

export type CreateOrgState = { status: "idle" | "error"; messageKey?: string };

const TR_MAP: Record<string, string> = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u" };

export function slugify(input: string) {
  return input
    .toLocaleLowerCase("tr-TR")
    .replace(/[çğıöşü]/g, (c) => TR_MAP[c] ?? c)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}
