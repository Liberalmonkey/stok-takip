import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TablePagination } from "@/components/data-table/table-pagination";
import { PageHeader } from "@/components/shell/page-header";
import { CountCreateDialog } from "@/features/stock/components/count-create-dialog";
import { getWarehouseOptions } from "@/features/stock/queries";
import { requirePermission } from "@/lib/auth/require";
import { formatDateTime } from "@/lib/format";
import { pageRange, parseListParams } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

export default async function CountsPage({ params, searchParams }: PageProps<"/[orgSlug]/stock/counts">) {
  const { orgSlug } = await params;
  const ctx = await requirePermission(orgSlug, "stock.read");
  const lp = parseListParams(await searchParams);
  const { from, to } = pageRange(lp);
  const supabase = await createClient();
  const [warehouses, t, { data, count, error }, { data: cats }] = await Promise.all([
    getWarehouseOptions(ctx.org.id),
    getTranslations(),
    supabase
      .from("stock_counts")
      .select("id, number, status, note, created_at, posted_at, warehouse:warehouses(code), stock_count_lines(count)", { count: "exact" })
      .eq("org_id", ctx.org.id)
      .order("created_at", { ascending: false })
      .range(from, to),
    supabase.from("v_categories").select("id, path, sort_path").eq("org_id", ctx.org.id).is("archived_at", null).order("sort_path"),
  ]);
  if (error) throw error;

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("nav.counts")}
        actions={ctx.permissions.includes("stock.write") && (
          <CountCreateDialog orgSlug={orgSlug} orgId={ctx.org.id} warehouses={warehouses}
            categories={(cats ?? []).map((c) => ({ id: c.id!, path: c.path! }))} />
        )}
      />
      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-40">{t("stock.document")}</TableHead>
              <TableHead className="w-32">{t("fields.type")}</TableHead>
              <TableHead className="w-24">{t("fields.warehouse")}</TableHead>
              <TableHead>{t("stock.note")}</TableHead>
              <TableHead className="w-20 text-right">{t("stock.lines")}</TableHead>
              <TableHead className="w-40">{t("stock.date")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.length === 0 && <TableRow><TableCell colSpan={6} className="h-24 text-center text-muted-foreground">{t("table.empty")}</TableCell></TableRow>}
            {data.map((c) => (
              <TableRow key={c.id}>
                <TableCell><Link href={`/${orgSlug}/stock/counts/${c.id}`} className="font-mono text-xs font-medium hover:underline">{c.number}</Link></TableCell>
                <TableCell><Badge variant={c.status === "counting" ? "default" : c.status === "posted" ? "secondary" : "outline"}>{t(`countStatus.${c.status}`)}</Badge></TableCell>
                <TableCell className="font-mono text-xs">{c.warehouse?.code}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{c.note}</TableCell>
                <TableCell className="text-right">{c.stock_count_lines[0]?.count ?? 0}</TableCell>
                <TableCell className="text-xs tabular-nums">{formatDateTime(c.posted_at ?? c.created_at)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <TablePagination page={lp.page} size={lp.size} total={count ?? 0} />
    </div>
  );
}
