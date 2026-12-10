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
import { formatDateTime } from "@/lib/format";
import { ilikePattern, pageRange, parseListParams } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

const STATUSES = ["draft", "in_transit", "received", "cancelled"] as const;
const statusVariant = (s: string) =>
  s === "received" ? "secondary" : s === "in_transit" ? "default" : s === "cancelled" ? "outline" : "outline";

export default async function TransfersPage({ params, searchParams }: PageProps<"/[orgSlug]/stock/transfers">) {
  const { orgSlug } = await params;
  const ctx = await requirePermission(orgSlug, "stock.read");
  const sp = await searchParams;
  const lp = parseListParams(sp);
  const { from, to } = pageRange(lp);
  const status = typeof sp.status === "string" && (STATUSES as readonly string[]).includes(sp.status) ? sp.status : null;
  const supabase = await createClient();
  const t = await getTranslations();

  let query = supabase
    .from("stock_transfers")
    .select("id, number, status, created_at, dispatched_at, received_at, note, from:warehouses!stock_transfers_from_warehouse_id_fkey(code), to:warehouses!stock_transfers_to_warehouse_id_fkey(code), stock_transfer_lines(count)", { count: "exact" })
    .eq("org_id", ctx.org.id)
    .order("created_at", { ascending: false })
    .range(from, to);
  if (status) query = query.eq("status", status as (typeof STATUSES)[number]);
  if (lp.q) query = query.ilike("number", ilikePattern(lp.q));
  const { data, count, error } = await query;
  if (error) throw error;

  return (
    <div className="space-y-4">
      <PageHeader title={t("nav.transfers")} />
      <TableToolbar showArchivedToggle={false}>
        <UrlSelect param="status" allLabel={t("stock.allStatuses")} options={STATUSES.map((s) => ({ value: s, label: t(`transferStatus.${s}`) }))} />
        {ctx.permissions.includes("stock.write") && (
          <Button size="sm" asChild><Link href={`/${orgSlug}/stock/transfers/new`}><Plus className="size-4" />{t("stock.newTransfer")}</Link></Button>
        )}
      </TableToolbar>
      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-40">{t("stock.document")}</TableHead>
              <TableHead className="w-32">{t("fields.type")}</TableHead>
              <TableHead>{t("stock.route")}</TableHead>
              <TableHead className="w-20 text-right">{t("stock.lines")}</TableHead>
              <TableHead className="w-40">{t("stock.date")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.length === 0 && <TableRow><TableCell colSpan={5} className="h-24 text-center text-muted-foreground">{t("table.empty")}</TableCell></TableRow>}
            {data.map((r) => (
              <TableRow key={r.id}>
                <TableCell><Link href={`/${orgSlug}/stock/transfers/${r.id}`} className="font-mono text-xs font-medium hover:underline">{r.number}</Link></TableCell>
                <TableCell><Badge variant={statusVariant(r.status)}>{t(`transferStatus.${r.status}`)}</Badge></TableCell>
                <TableCell className="font-mono text-xs">{r.from?.code} → {r.to?.code}{r.note ? <span className="ml-2 font-sans text-muted-foreground">{r.note}</span> : null}</TableCell>
                <TableCell className="text-right">{r.stock_transfer_lines[0]?.count ?? 0}</TableCell>
                <TableCell className="text-xs tabular-nums">{formatDateTime(r.received_at ?? r.dispatched_at ?? r.created_at)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <TablePagination page={lp.page} size={lp.size} total={count ?? 0} />
    </div>
  );
}
