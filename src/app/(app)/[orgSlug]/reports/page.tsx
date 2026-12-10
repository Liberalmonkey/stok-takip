import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shell/page-header";
import { requirePermission } from "@/lib/auth/require";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ExportMenu } from "@/features/reports/components/export-menu";
import { RangeLinks } from "@/features/reports/components/range-links";
import { ReportTable } from "@/features/reports/components/report-table";
import { RANGED, REPORT_COLUMNS, type ReportKind } from "@/features/reports/datasets";
import { fetchDataset } from "@/features/reports/fetch";
import { resolveRange } from "@/features/reports/range";

const TABS = ["valuation", "turnover", "dead_stock", "margin"] as const satisfies readonly ReportKind[];
const DEAD_DAYS = ["30", "60", "90", "180", "365"] as const;

export default async function ReportsPage({ params, searchParams }: PageProps<"/[orgSlug]/reports">) {
  const { orgSlug } = await params;
  const ctx = await requirePermission(orgSlug, "reports.read");
  const sp = await searchParams;
  const tab = (TABS as readonly string[]).includes(String(sp.tab)) ? (sp.tab as (typeof TABS)[number]) : "valuation";
  const range = resolveRange(sp, ctx.org.timezone);
  const t = await getTranslations();
  const rows = await fetchDataset(tab, ctx.org.id, { ...range, timeZone: ctx.org.timezone });
  const base = `/${orgSlug}/reports`;
  const rangeParams: Record<string, string> = range.preset === "custom" ? { from: range.from, to: range.to } : { range: range.preset };
  const exportParams = { ...rangeParams, days: String(range.days) };

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("nav.reports")}
        description={t(`reports.desc.${tab}`)}
        actions={<ExportMenu orgSlug={orgSlug} dataset={tab} params={exportParams} />}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="inline-flex rounded-lg border bg-card p-0.5 text-sm" aria-label={t("nav.reports")}>
          {TABS.map((k) => (
            <Link
              key={k}
              href={`${base}?${new URLSearchParams({ ...rangeParams, days: String(range.days), tab: k })}`}
              aria-current={tab === k ? "page" : undefined}
              className={cn("rounded-md px-3 py-1.5 text-muted-foreground hover:text-foreground", tab === k && "bg-muted font-medium text-foreground")}
            >
              {t(`io.dataset.${k}`)}
            </Link>
          ))}
        </nav>
        {RANGED.has(tab) && (
          <div className="flex items-center gap-3">
            <span className="text-xs text-muted-foreground tabular-nums">{formatDate(range.from)} – {formatDate(range.to)}</span>
            <RangeLinks path={base} range={range} params={{ tab }} />
          </div>
        )}
        {tab === "dead_stock" && (
          <div className="inline-flex rounded-full border bg-card p-0.5 text-sm" role="group" aria-label={t("reports.idleFor")}>
            {DEAD_DAYS.map((d) => (
              <Link key={d} href={`${base}?tab=dead_stock&days=${d}`} aria-current={String(range.days) === d ? "page" : undefined}
                className={cn("rounded-full px-3 py-1 text-muted-foreground hover:text-foreground",
                  String(range.days) === d && "bg-primary text-primary-foreground hover:text-primary-foreground")}>
                {t("reports.days", { count: Number(d) })}
              </Link>
            ))}
          </div>
        )}
      </div>
      <ReportTable columns={REPORT_COLUMNS[tab]} rows={rows} currency={ctx.org.base_currency} />
      {tab === "turnover" && <p className="text-xs text-muted-foreground">{t("reports.turnoverNote")}</p>}
    </div>
  );
}
