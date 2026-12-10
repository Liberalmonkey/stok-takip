export type ListParams = {
  q: string;
  page: number;
  size: number;
  sort: string | null;
  dir: "asc" | "desc";
  archived: boolean;
};

type RawParams = Record<string, string | string[] | undefined>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Parses table URL params. `allowedSorts` whitelists sortable columns (prevents arbitrary order-by). */
export function parseListParams(raw: RawParams, allowedSorts: readonly string[] = []): ListParams {
  const page = Math.max(1, Number.parseInt(first(raw.page) ?? "1", 10) || 1);
  const sizeRaw = Number.parseInt(first(raw.size) ?? "25", 10);
  const size = [10, 25, 50, 100].includes(sizeRaw) ? sizeRaw : 25;
  const sortRaw = first(raw.sort) ?? null;
  return {
    q: (first(raw.q) ?? "").trim().slice(0, 100),
    page,
    size,
    sort: sortRaw && allowedSorts.includes(sortRaw) ? sortRaw : null,
    dir: first(raw.dir) === "desc" ? "desc" : "asc",
    archived: first(raw.archived) === "1",
  };
}

export function pageRange(p: ListParams) {
  const from = (p.page - 1) * p.size;
  return { from, to: from + p.size - 1 };
}

/** Escapes a user search term for PostgREST `ilike` filters. */
export function ilikePattern(q: string) {
  return `%${q.replace(/[%_,()*\\]/g, " ").trim()}%`;
}
