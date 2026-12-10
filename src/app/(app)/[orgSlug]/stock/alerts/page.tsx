import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowDownToLine } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { UrlSwitch } from "@/components/data-table/url-filters";
import { PageHeader } from "@/components/shell/page-header";
import { RealtimeRefresh } from "@/features/stock/components/realtime-refresh";
import { requirePermission } from "@/lib/auth/require";
import { formatDateTime, formatQty } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export default async function AlertsPage({ params, searchParams }: PageProps<"/[orgSlug]/stock/alerts">) {
  const { orgSlug } = await params;
  const ctx = await requirePermission(orgSlug, "stock.read");
  const showResolved = (await searchParams).resolved === "1";
  const supabase = await createClient();
  let query = supabase
    .from("reorder_alerts")
    .select(`id, available, reorder_point, triggered_at, resolved_at, warehouse:warehouses(code),
      variant:product_variants(id, sku, name, reorder_qty, product:products(id, name, uom:uoms!products_base_uom_id_fkey(code)))`)
    .eq("org_id", ctx.org.id)
    .order("triggered_at", { ascending: false })
    .limit(200);
  if (!showResolved) query = query.is("resolved_at", null);
  const [{ data, error }, t] = await Promise.all([query, getTranslations()]);
  if (error) throw error;

  return (
    <div className="space-y-4">
      <RealtimeRefresh orgId={ctx.org.id} tables={["reorder_alerts"]} />
      <PageHeader title={t("nav.alerts")} description={t("stock.alertsHint")} actions={<UrlSwitch param="resolved" label={t("stock.showResolved")} />} />
      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("fields.name")}</TableHead>
              <TableHead className="w-24">{t("fields.warehouse")}</TableHead>
              <TableHead className="w-28 text-right">{t("stock.available")}</TableHead>
              <TableHead className="w-28 text-right">{t("stock.reorderPoint")}</TableHead>
              <TableHead className="w-28 text-right">{t("stock.suggestedQty")}</TableHead>
              <TableHead className="w-40">{t("stock.date")}</TableHead>
              <TableHead className="w-32" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.length === 0 && <TableRow><TableCell colSpan={7} className="h-24 text-center text-muted-foreground">{t("stock.noAlerts")}</TableCell></TableRow>}
            {data.map((a) => {
              const reorderQty = Number(a.variant?.reorder_qty ?? 0);
              const suggested = Math.max(reorderQty, Number(a.reorder_point) - Number(a.available));
              return (
                <TableRow key={a.id}>
                  <TableCell>
                    <Link href={`/${orgSlug}/products/${a.variant?.product?.id}`} className="font-medium hover:underline">
                      {a.variant?.product?.name}{a.variant?.name ? ` · ${a.variant.name}` : ""}
                    </Link>
                    <div className="font-mono text-xs text-muted-foreground">{a.variant?.sku}</div>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{a.warehouse?.code}</TableCell>
                  <TableCell className="text-right tabular-nums font-medium text-destructive">{formatQty(a.available, 4)} <span className="text-xs text-muted-foreground">{a.variant?.product?.uom?.code}</span></TableCell>
                  <TableCell className="text-right tabular-nums">{formatQty(a.reorder_point, 4)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatQty(suggested, 4)}</TableCell>
                  <TableCell className="text-xs tabular-nums">
                    {formatDateTime(a.triggered_at)}
                    {a.resolved_at && <Badge variant="secondary" className="ml-1">{t("stock.resolved")}</Badge>}
                  </TableCell>
                  <TableCell className="text-right">
                    {!a.resolved_at && ctx.permissions.includes("stock.write") && (
                      <Button size="sm" variant="outline" asChild>
                        <Link href={`/${orgSlug}/stock/adjustments/new?kind=receipt`}><ArrowDownToLine className="size-4" />{t("stock.newReceipt")}</Link>
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
