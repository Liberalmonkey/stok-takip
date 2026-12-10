import { addDays, todayIn } from "@/lib/format";

export const RANGE_PRESETS = ["7", "30", "90", "365"] as const;
export type RangePreset = (typeof RANGE_PRESETS)[number] | "custom";
export type DateRange = { from: string; to: string; days: number; preset: RangePreset };

type Raw = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const ISO = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Reads `?range=7|30|90|365` or `?from&to` (custom), plus `?days` for dead stock.
 * Dates are local to the organization's time zone. Custom ranges are capped at 366 days.
 */
export function resolveRange(raw: Raw, timeZone: string): DateRange {
  const today = todayIn(timeZone);
  const daysRaw = Number.parseInt(first(raw.days) ?? "90", 10);
  const days = [30, 60, 90, 180, 365].includes(daysRaw) ? daysRaw : 90;
  const from = first(raw.from);
  const to = first(raw.to);
  if (from && to && ISO.test(from) && ISO.test(to) && from <= to) {
    const capped = addDays(to, -365) > from ? addDays(to, -365) : from;
    return { from: capped, to, days, preset: "custom" };
  }
  const r = first(raw.range);
  const preset = (RANGE_PRESETS as readonly string[]).includes(r ?? "") ? (r as RangePreset) : "30";
  return { from: addDays(today, -(Number(preset) - 1)), to: today, days, preset };
}
