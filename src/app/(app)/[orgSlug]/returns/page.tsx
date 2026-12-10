import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TablePagination } from "@/components/data-table/table-pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { UrlSelect } from "@/components/data-table/url-filters";
import { PageHeader } from "@/components/shell/page-header";
import { requirePermission } from "@/lib/auth/require";
import { formatDateTime, formatQty } from "@/lib/format";
import { ilikePattern, pageRange, parseListParams } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

const DIRECTIONS = ["customer", "supplier"] as const;

export default async function ReturnsPage({ params, searchParams }: PageProps<"/[orgSlug]/returns">) {
  const { orgSlug } = await params;
  const ctx = await requirePermission(orgSlug, "sales.read");
  const sp = await searchParams;
  const lp = parseListParams(sp);
  const { from, to } = pageRange(lp);
  const direction = typeof sp.direction === "string" && (DIRECTIONS as readonly string[]).includes(sp.direction) ? sp.direction : null;
  const supabase = await createClient();
  const t = await getTranslations();

  let query = supabase
    .from("returns")
    .select("id, number, direction, reason, posted_at, partner:partners!inner(name), so:sales_orders(id, number), po:purchase_orders(id, number), warehouse:warehouses(code), lines:return_lines(qty, disposition)", { count: "exact" })
    .eq("org_id", ctx.org.id)
    .order("posted_at", { ascending: false })
    .range(from, to);
  if (direction) query = query.eq("direction", direction as (typeof DIRECTIONS)[number]);
  if (lp.q) query = query.ilike("number", ilikePattern(lp.q));
  const { data, count, error } = await query;
  if (error) throw error;

  return (
    <div className="space-y-4">
      <PageHeader title={t("nav.returns")} />
      <TableToolbar showArchivedToggle={false}>
        <UrlSelect param="direction" allLabel={t("returns.allDirections")} options={DIRECTIONS.map((d) => ({ value: d, label: t(`returnDirection.${d}`) }))} />
        {ctx.permissions.includes("stock.write") && (
          <Button size="sm" asChild><Link href={`/${orgSlug}/returns/new`}><Plus className="size-4" />{t("returns.new")}</Link></Button>
        )}
      </TableToolbar>
      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-40">{t("stock.document")}</TableHead>
              <TableHead className="w-36">{t("returns.direction")}</TableHead>
              <TableHead>{t("returns.partner")}</TableHead>
              <TableHead className="w-40">{t("orders.order")}</TableHead>
              <TableHead className="w-24">{t("fields.warehouse")}</TableHead>
              <TableHead className="w-28 text-right">{t("orders.qty")}</TableHead>
              <TableHead className="w-40">{t("stock.date")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.length === 0 && <TableRow><TableCell colSpan={7} className="h-24 text-center text-muted-foreground">{t("table.empty")}</TableCell></TableRow>}
            {data.map((r) => {
              const order = r.so ? { href: `/${orgSlug}/sales-orders/${r.so.id}`, number: r.so.number } : r.po ? { href: `/${orgSlug}/purchase-orders/${r.po.id}`, number: r.po.number } : null;
              const scrapped = r.lines.filter((l) => l.disposition === "scrap").reduce((s, l) => s + Number(l.qty), 0);
              return (
                <TableRow key={r.id}>
                  <TableCell className="font-mono text-xs font-medium">{r.number}</TableCell>
                  <TableCell><Badge variant="outline">{t(`returnDirection.${r.direction}`)}</Badge></TableCell>
                  <TableCell>{r.partner.name}{r.reason ? <span className="ml-2 text-muted-foreground">{r.reason}</span> : null}</TableCell>
                  <TableCell>{order ? <Link href={order.href} className="font-mono text-xs text-primary hover:underline">{order.number}</Link> : "—"}</TableCell>
                  <TableCell className="font-mono text-xs">{r.warehouse?.code}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatQty(r.lines.reduce((s, l) => s + Number(l.qty), 0), 4)}
                    {scrapped > 0 && <div className="text-xs text-muted-foreground">{t("returnDisposition.scrap")}: {formatQty(scrapped, 4)}</div>}
                  </TableCell>
                  <TableCell className="text-xs tabular-nums">{formatDateTime(r.posted_at)}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      <TablePagination page={lp.page} size={lp.size} total={count ?? 0} />
    </div>
  );
}
