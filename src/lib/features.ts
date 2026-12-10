import type { Json } from "@/types/database";

export const FEATURE_KEYS = [
  "variants",
  "multi_warehouse",
  "bins",
  "lots",
  "serials",
  "expiry",
  "bom",
  "purchasing",
  "sales",
  "returns_rma",
  "invoicing",
  "price_lists",
  "client_owned_stock",
] as const;
export type FeatureKey = (typeof FEATURE_KEYS)[number];
export type FeatureFlags = Record<FeatureKey, boolean>;

/** Reads `organizations.settings.features`; unknown keys default to false. */
export function readFeatures(settings: Json): FeatureFlags {
  const raw =
    settings && typeof settings === "object" && !Array.isArray(settings)
      ? (settings as Record<string, Json | undefined>).features
      : undefined;
  const source = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  return Object.fromEntries(
    FEATURE_KEYS.map((key) => [key, (source as Record<string, Json | undefined>)[key] === true]),
  ) as FeatureFlags;
}
