import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AlertTriangle, Archive, Coins, HandCoins, ShoppingCart, TrendingUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/shell/page-header";
import { getOrgContext } from "@/lib/auth/session";
import { formatDateTime, formatMoney, formatPct, formatQty } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { KpiCard } from "@/features/reports/components/kpi-card";
import { RangeLinks } from "@/features/reports/components/range-links";
import { SalesChart } from "@/features/reports/components/sales-chart";
import { resolveRange } from "@/features/reports/range";

type Kpis = {
  stock_value: number; low_stock: number; open_alerts: number; dead_stock_value: number; open_po: number; open_so: number;
  receivable: number; payable: number; overdue_receivable: number; revenue: number; cost: number; margin: number;
};

export default async function DashboardPage({ params, searchParams }: PageProps<"/[orgSlug]">) {
  const { orgSlug } = await params;
  const [ctx, t] = await Promise.all([getOrgContext(orgSlug), getTranslations()]);
  const range = resolveRange(await searchParams, ctx.org.timezone);
  const can = (p: (typeof ctx.permissions)[number]) => ctx.permissions.includes(p);
  const currency = ctx.org.base_currency;
  const money = (v: number | string | null | undefined) => formatMoney(v, currency);
  const supabase = await createClient();
  const base = `/${orgSlug}`;

  const [kpis, series, top, low, moves] = await Promise.all([
    can("reports.read") ? supabase.rpc("report_kpis", { p_org: ctx.org.id, p_from: range.from, p_to: range.to }) : null,
    can("reports.read") ? supabase.rpc("report_sales_series", { p_org: ctx.org.id, p_from: range.from, p_to: range.to }) : null,
    can("reports.read") ? supabase.rpc("report_margin", { p_org: ctx.org.id, p_from: range.from, p_to: range.to }).limit(5) : null,
    can("stock.read")
      ? supabase.from("v_stock_by_variant").select("variant_id, warehouse_id, product_name, sku, warehouse_code, available, reorder_point, uom_code")
          .eq("org_id", ctx.org.id).filter("is_low", "eq", "true").order("available").limit(6)
      : null,
    can("stock.read")
      ? supabase.from("v_stock_movements").select("id, performed_at, movement_type, product_name, sku, qty, warehouse_code, source_number")
          .eq("org_id", ctx.org.id).order("performed_at", { ascending: false }).limit(6)
      : null,
  ]);
  for (const r of [kpis, series, top, low, moves]) if (r?.error) throw r.error;
  const k = kpis?.data as Kpis | null | undefined;
  const marginPct = k && Number(k.revenue) !== 0 ? (Number(k.margin) / Number(k.revenue)) * 100 : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${t("dashboard.welcome")}, ${ctx.user.fullName ?? ctx.user.email}`}
        description={ctx.org.name}
        actions={can("reports.read") ? <RangeLinks path={base} range={range} /> : undefined}
      />

      {k && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <KpiCard title={t("dashboard.stockValue")} value={money(k.stock_value)} icon={Coins} href={`${base}/reports?tab=valuation`}
            hint={t("dashboard.deadStockHint", { value: money(k.dead_stock_value) })} />
          <KpiCard title={t("dashboard.revenue")} value={money(k.revenue)} icon={TrendingUp} href={`${base}/reports?tab=margin&range=${range.preset}`}
            hint={t("dashboard.marginHint", { value: money(k.margin), pct: formatPct(marginPct) })} />
          {can("finance.read") && (
            <KpiCard title={t("dashboard.receivable")} value={money(k.receivable)} icon={HandCoins} href={`${base}/invoices?type=sales&status=overdue`}
              tone={Number(k.overdue_receivable) > 0 ? "danger" : undefined}
              hint={t("dashboard.receivableHint", { overdue: money(k.overdue_receivable), payable: money(k.payable) })} />
          )}
          <KpiCard title={t("dashboard.lowStock")} value={formatQty(k.low_stock)} icon={AlertTriangle} href={`${base}/stock/alerts`}
            tone={Number(k.low_stock) > 0 ? "warning" : undefined} hint={t("dashboard.alertsHint", { count: Number(k.open_alerts) })} />
          <KpiCard title={t("dashboard.openOrders")} value={formatQty(Number(k.open_so) + Number(k.open_po))} icon={ShoppingCart}
            href={`${base}/sales-orders`} hint={t("dashboard.openOrdersHint", { so: Number(k.open_so), po: Number(k.open_po) })} />
          <KpiCard title={t("dashboard.deadStock")} value={money(k.dead_stock_value)} icon={Archive} href={`${base}/reports?tab=dead_stock`}
            hint={t("dashboard.deadStockDays")} />
        </div>
      )}

      {series?.data && (
        <div className="grid gap-4 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader><CardTitle className="text-base">{t("dashboard.salesTrend")}</CardTitle></CardHeader>
            <CardContent className="px-2 sm:px-4">
              <SalesChart currency={currency} data={series.data.map((d) => ({ day: d.day, revenue: Number(d.revenue), cost: Number(d.cost) }))} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-base">{t("dashboard.topProducts")}</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {(top?.data ?? []).length === 0 && <p className="text-sm text-muted-foreground">{t("dashboard.noSales")}</p>}
              {(top?.data ?? []).map((r) => (
                <div key={r.variant_id} className="flex items-center justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <div className="truncate font-medium">{r.product_name}</div>
                    <div className="font-mono text-xs text-muted-foreground">{r.sku} · {formatQty(r.qty, 2)}</div>
                  </div>
                  <div className="text-right tabular-nums">
                    <div>{money(r.revenue)}</div>
                    <div className="text-xs text-muted-foreground">{formatPct(r.margin_pct)}</div>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {(low || moves) && (
        <div className="grid gap-4 lg:grid-cols-2">
          {low && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base">{t("dashboard.lowStockList")}</CardTitle>
                <Link href={`${base}/stock?low=1`} className="text-sm text-primary hover:underline">{t("dashboard.viewAll")}</Link>
              </CardHeader>
              <CardContent className="space-y-2">
                {(low.data ?? []).length === 0 && <p className="text-sm text-muted-foreground">{t("dashboard.noLowStock")}</p>}
                {(low.data ?? []).map((r) => (
                  <div key={`${r.variant_id}-${r.warehouse_id}`} className="flex items-center justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <div className="truncate font-medium">{r.product_name}</div>
                      <div className="font-mono text-xs text-muted-foreground">{r.sku} · {r.warehouse_code}</div>
                    </div>
                    <div className="text-right tabular-nums">
                      <span className="font-medium text-warning">{formatQty(r.available, 2)}</span>
                      <span className="text-muted-foreground"> / {formatQty(r.reorder_point, 2)} {r.uom_code}</span>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
          {moves && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base">{t("dashboard.recentMovements")}</CardTitle>
                <Link href={`${base}/stock/movements`} className="text-sm text-primary hover:underline">{t("dashboard.viewAll")}</Link>
              </CardHeader>
              <CardContent className="space-y-2">
                {(moves.data ?? []).length === 0 && <p className="text-sm text-muted-foreground">{t("table.empty")}</p>}
                {(moves.data ?? []).map((m) => (
                  <div key={m.id} className="flex items-center justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="shrink-0">{t(`movementType.${m.movement_type}` as never)}</Badge>
                        <span className="truncate">{m.product_name}</span>
                      </div>
                      <div className="text-xs text-muted-foreground">{formatDateTime(m.performed_at)} · {m.warehouse_code}{m.source_number ? ` · ${m.source_number}` : ""}</div>
                    </div>
                    <span className={`tabular-nums font-medium ${Number(m.qty) < 0 ? "text-destructive" : "text-success"}`}>
                      {Number(m.qty) > 0 ? "+" : ""}{formatQty(m.qty, 2)}
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
