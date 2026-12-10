import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowDownToLine, ArrowUpFromLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { TablePagination } from "@/components/data-table/table-pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { UrlSelect, UrlSwitch } from "@/components/data-table/url-filters";
import { PageHeader } from "@/components/shell/page-header";
import { RealtimeRefresh } from "@/features/stock/components/realtime-refresh";
import { StockLevelsView, type StockRow } from "@/features/stock/components/stock-levels-view";
import { getWarehouseOptions } from "@/features/stock/queries";
import { requirePermission } from "@/lib/auth/require";
import { formatMoney } from "@/lib/format";
import { ilikePattern, pageRange, parseListParams } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

const SORTS = ["product_name", "on_hand", "available", "stock_value"] as const;

export default async function StockPage({ params, searchParams }: PageProps<"/[orgSlug]/stock">) {
  const { orgSlug } = await params;
  const ctx = await requirePermission(orgSlug, "stock.read");
  const sp = await searchParams;
  const lp = parseListParams(sp, SORTS);
  const { from, to } = pageRange(lp);
  const wh = typeof sp.wh === "string" ? sp.wh : null;
  const byLocation = sp.view === "location";
  const lowOnly = sp.low === "1";
  const showZero = sp.zero === "1";
  const supabase = await createClient();
  const [warehouses, t] = await Promise.all([getWarehouseOptions(ctx.org.id), getTranslations()]);

  const view = byLocation ? "v_stock_on_hand" : "v_stock_by_variant";
  let query = supabase
    .from(view)
    .select("*", { count: "exact" })
    .eq("org_id", ctx.org.id)
    .order(lp.sort ?? "product_name", { ascending: lp.sort ? lp.dir === "asc" : true })
    .order("sku")
    .range(from, to);
  if (wh) query = query.eq("warehouse_id", wh);
  if (!showZero) query = query.neq("on_hand", 0);
  if (lowOnly && !byLocation) query = query.filter("is_low", "eq", "true");
  if (lp.q) query = query.or(`product_name.ilike.${ilikePattern(lp.q)},sku.ilike.${ilikePattern(lp.q)}`);
  const { data, count, error } = await query;
  if (error) throw error;

  type Raw = Record<string, unknown>;
  const raw = (data ?? []) as Raw[];
  const productIds = [...new Set(raw.map((r) => r.product_id as string))];
  const { data: products } = productIds.length
    ? await supabase.from("products").select("id, tracking").in("id", productIds)
    : { data: [] };
  const tracking = new Map((products ?? []).map((p) => [p.id, p.tracking]));

  const rows: StockRow[] = raw.map((r) => ({
    key: byLocation ? (r.id as string) : `${r.variant_id}:${r.warehouse_id}`,
    variant_id: r.variant_id as string,
    product_id: r.product_id as string,
    product_name: r.product_name as string,
    sku: r.sku as string,
    variant_name: (r.variant_name as string | null) ?? null,
    warehouse_id: r.warehouse_id as string,
    warehouse_code: r.warehouse_code as string,
    location_id: byLocation ? (r.location_id as string) : null,
    location_code: byLocation ? (r.location_code as string) : null,
    lot_id: byLocation ? ((r.lot_id as string | null) ?? null) : null,
    lot_no: byLocation ? ((r.lot_no as string | null) ?? null) : null,
    expiry_date: byLocation ? ((r.expiry_date as string | null) ?? null) : null,
    uom_code: r.uom_code as string,
    on_hand: Number(r.on_hand),
    reserved: Number(r.reserved),
    available: Number(r.available),
    avg_cost: Number(r.avg_cost),
    stock_value: Number(r.stock_value),
    reorder_point: Number(r.reorder_point ?? 0),
    tracking: tracking.get(r.product_id as string) ?? "none",
  }));

  // Total value for the current warehouse filter (all pages).
  let totalQuery = supabase.from("stock_costs").select("qty, avg_cost").eq("org_id", ctx.org.id).neq("qty", 0);
  if (wh) totalQuery = totalQuery.eq("warehouse_id", wh);
  const { data: costs } = await totalQuery;
  const totalValue = (costs ?? []).reduce((s, c) => s + Number(c.qty) * Number(c.avg_cost), 0);
  const canWrite = ctx.permissions.includes("stock.write");

  return (
    <div className="space-y-4">
      <RealtimeRefresh orgId={ctx.org.id} />
      <PageHeader
        title={t("nav.stockLevels")}
        actions={canWrite && (
          <>
            <Button size="sm" variant="outline" asChild>
              <Link href={`/${orgSlug}/stock/adjustments/new?kind=issue`}><ArrowUpFromLine className="size-4" />{t("stock.newIssue")}</Link>
            </Button>
            <Button size="sm" asChild>
              <Link href={`/${orgSlug}/stock/adjustments/new?kind=receipt`}><ArrowDownToLine className="size-4" />{t("stock.newReceipt")}</Link>
            </Button>
          </>
        )}
      />
      <Card className="py-3">
        <CardContent className="flex items-center gap-6 px-4 text-sm">
          <span className="text-muted-foreground">{t("stock.totalValue")}</span>
          <span className="font-heading text-lg font-medium tabular-nums">{formatMoney(totalValue, ctx.org.base_currency)}</span>
        </CardContent>
      </Card>
      <TableToolbar showArchivedToggle={false}>
        <UrlSelect param="wh" allLabel={t("stock.allWarehouses")} options={warehouses.map((w) => ({ value: w.id, label: `${w.code} — ${w.name}` }))} />
        <UrlSelect param="view" className="w-40" options={[
          { value: "variant", label: t("stock.byProduct") },
          { value: "location", label: t("stock.byLocation") },
        ]} />
        {!byLocation && <UrlSwitch param="low" label={t("stock.lowOnly")} />}
        <UrlSwitch param="zero" label={t("stock.showZero")} />
      </TableToolbar>
      <StockLevelsView
        orgSlug={orgSlug}
        orgId={ctx.org.id}
        rows={rows}
        warehouses={warehouses}
        byLocation={byLocation}
        currency={ctx.org.base_currency}
        canWrite={canWrite}
      />
      <TablePagination page={lp.page} size={lp.size} total={count ?? 0} />
    </div>
  );
}
