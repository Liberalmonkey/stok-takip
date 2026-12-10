import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TablePagination } from "@/components/data-table/table-pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { UrlSelect } from "@/components/data-table/url-filters";
import { PageHeader } from "@/components/shell/page-header";
import { DocumentsView, type DocumentRow } from "@/features/stock/components/documents-view";
import { DOC_KINDS } from "@/features/stock/schemas";
import { requirePermission } from "@/lib/auth/require";
import { ilikePattern, pageRange, parseListParams } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

export default async function StockDocumentsPage({ params, searchParams }: PageProps<"/[orgSlug]/stock/adjustments">) {
  const { orgSlug } = await params;
  const ctx = await requirePermission(orgSlug, "stock.read");
  const sp = await searchParams;
  const lp = parseListParams(sp);
  const { from, to } = pageRange(lp);
  const kind = typeof sp.kind === "string" && (DOC_KINDS as readonly string[]).includes(sp.kind) ? sp.kind : null;
  const supabase = await createClient();
  const t = await getTranslations();

  let query = supabase
    .from("stock_documents")
    .select("id, number, kind, posted_at, reason_code, note, warehouse:warehouses(code), stock_document_lines(total_cost)", { count: "exact" })
    .eq("org_id", ctx.org.id)
    .order("posted_at", { ascending: false })
    .range(from, to);
  if (kind) query = query.eq("kind", kind as (typeof DOC_KINDS)[number]);
  if (lp.q) query = query.or(`number.ilike.${ilikePattern(lp.q)},note.ilike.${ilikePattern(lp.q)}`);
  const { data, count, error } = await query;
  if (error) throw error;

  const rows: DocumentRow[] = data.map((d) => ({
    id: d.id, number: d.number, kind: d.kind, posted_at: d.posted_at, warehouse: d.warehouse?.code ?? "",
    reason_code: d.reason_code, note: d.note, lines: d.stock_document_lines.length,
    value: d.stock_document_lines.reduce((s, l) => s + Number(l.total_cost), 0),
  }));

  return (
    <div className="space-y-4">
      <PageHeader title={t("nav.adjustments")} />
      <TableToolbar showArchivedToggle={false}>
        <UrlSelect param="kind" allLabel={t("stock.allTypes")} options={DOC_KINDS.map((k) => ({ value: k, label: t(`docKind.${k}`) }))} />
        {ctx.permissions.includes("stock.write") && (
          <Button size="sm" asChild>
            <Link href={`/${orgSlug}/stock/adjustments/new${kind ? `?kind=${kind}` : ""}`}><Plus className="size-4" />{t("stock.newDocument")}</Link>
          </Button>
        )}
      </TableToolbar>
      <DocumentsView orgSlug={orgSlug} rows={rows} currency={ctx.org.base_currency} />
      <TablePagination page={lp.page} size={lp.size} total={count ?? 0} />
    </div>
  );
}
