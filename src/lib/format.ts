export function formatMoney(value: number | string | null | undefined, currency = "TRY", locale = "tr-TR") {
  const n = typeof value === "string" ? Number(value) : (value ?? 0);
  return new Intl.NumberFormat(locale, { style: "currency", currency, maximumFractionDigits: 2 }).format(n);
}

export function formatQty(value: number | string | null | undefined, decimals = 0, locale = "tr-TR") {
  const n = typeof value === "string" ? Number(value) : (value ?? 0);
  return new Intl.NumberFormat(locale, { maximumFractionDigits: Math.max(decimals, 0) }).format(n);
}

export function formatDateTime(value: string | null | undefined, locale = "tr-TR") {
  if (!value) return "—";
  return new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Istanbul" }).format(new Date(value));
}

export function formatDate(value: string | null | undefined, locale = "tr-TR") {
  if (!value) return "—";
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "Europe/Istanbul" }).format(new Date(value));
}

/** ISO date (YYYY-MM-DD) `days` from today; negative for the past. */
export function isoDateFromToday(days = 0) {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

/** Today's date (YYYY-MM-DD) in a time zone. */
export function todayIn(timeZone: string) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone }).format(new Date());
}

/** Adds days to an ISO date (YYYY-MM-DD). */
export function addDays(iso: string, days: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function formatPct(value: number | string | null | undefined, locale = "tr-TR") {
  if (value === null || value === undefined || value === "") return "—";
  return new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 }).format(Number(value) / 100);
}

function tzOffsetMs(utcMs: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(new Date(utcMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second")) - utcMs;
}

/** UTC instant (ISO string) of 00:00 on a local date in a time zone. */
export function zonedDayStart(iso: string, timeZone: string) {
  const guess = Date.parse(`${iso}T00:00:00Z`);
  return new Date(guess - tzOffsetMs(guess, timeZone)).toISOString();
}
