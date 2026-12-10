import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TablePagination } from "@/components/data-table/table-pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { PageHeader } from "@/components/shell/page-header";
import { requirePermission } from "@/lib/auth/require";
import { formatDateTime, formatQty } from "@/lib/format";
import { ilikePattern, pageRange, parseListParams } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

export default async function ShipmentsPage({ params, searchParams }: PageProps<"/[orgSlug]/shipments">) {
  const { orgSlug } = await params;
  const ctx = await requirePermission(orgSlug, "sales.read");
  const lp = parseListParams(await searchParams);
  const { from, to } = pageRange(lp);
  const supabase = await createClient();
  const t = await getTranslations();

  let query = supabase
    .from("shipments")
    .select("id, number, posted_at, carrier, tracking_no, note, so:sales_orders!inner(id, number, partner:partners!inner(name)), warehouse:warehouses(code), lines:shipment_lines(qty)", { count: "exact" })
    .eq("org_id", ctx.org.id)
    .order("posted_at", { ascending: false })
    .range(from, to);
  if (lp.q) query = query.or(`number.ilike.${ilikePattern(lp.q)},tracking_no.ilike.${ilikePattern(lp.q)}`);
  const { data, count, error } = await query;
  if (error) throw error;

  return (
    <div className="space-y-4">
      <PageHeader title={t("nav.shipments")} />
      <TableToolbar showArchivedToggle={false} />
      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-40">{t("stock.document")}</TableHead>
              <TableHead className="w-40">{t("orders.order")}</TableHead>
              <TableHead>{t("orders.customer")}</TableHead>
              <TableHead className="w-24">{t("fields.warehouse")}</TableHead>
              <TableHead>{t("orders.carrier")}</TableHead>
              <TableHead className="w-28 text-right">{t("orders.qty")}</TableHead>
              <TableHead className="w-40">{t("stock.date")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.length === 0 && <TableRow><TableCell colSpan={7} className="h-24 text-center text-muted-foreground">{t("table.empty")}</TableCell></TableRow>}
            {data.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="font-mono text-xs font-medium">{r.number}</TableCell>
                <TableCell><Link href={`/${orgSlug}/sales-orders/${r.so.id}`} className="font-mono text-xs text-primary hover:underline">{r.so.number}</Link></TableCell>
                <TableCell>{r.so.partner.name}</TableCell>
                <TableCell className="font-mono text-xs">{r.warehouse?.code}</TableCell>
                <TableCell className="text-muted-foreground">{[r.carrier, r.tracking_no].filter(Boolean).join(" · ") || "—"}</TableCell>
                <TableCell className="text-right tabular-nums">{formatQty(r.lines.reduce((s, l) => s + Number(l.qty), 0), 4)}</TableCell>
                <TableCell className="text-xs tabular-nums">{formatDateTime(r.posted_at)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <TablePagination page={lp.page} size={lp.size} total={count ?? 0} />
    </div>
  );
}
