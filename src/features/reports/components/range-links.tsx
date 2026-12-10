import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { cn } from "@/lib/utils";
import { RANGE_PRESETS, type DateRange } from "../range";

/** Period switcher as plain links (keeps other query params). */
export async function RangeLinks({ path, range, params = {} }: { path: string; range: DateRange; params?: Record<string, string> }) {
  const t = await getTranslations("reports");
  return (
    <div className="inline-flex rounded-full border bg-card p-0.5 text-sm" role="group" aria-label={t("period")}>
      {RANGE_PRESETS.map((p) => (
        <Link
          key={p}
          href={`${path}?${new URLSearchParams({ ...params, range: p })}`}
          aria-current={range.preset === p ? "page" : undefined}
          className={cn(
            "rounded-full px-3 py-1 text-muted-foreground transition-colors hover:text-foreground",
            range.preset === p && "bg-primary text-primary-foreground hover:text-primary-foreground",
          )}
        >
          {t(`range.${p}`)}
        </Link>
      ))}
    </div>
  );
}
