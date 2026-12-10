import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TablePagination } from "@/components/data-table/table-pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { UrlSelect } from "@/components/data-table/url-filters";
import { PageHeader } from "@/components/shell/page-header";
import { requirePermission } from "@/lib/auth/require";
import { formatDate, formatMoney } from "@/lib/format";
import { ilikePattern, pageRange, parseListParams } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

const METHODS = ["bank", "cash", "card", "other"] as const;

export default async function PaymentsPage({ params, searchParams }: PageProps<"/[orgSlug]/payments">) {
  const { orgSlug } = await params;
  const ctx = await requirePermission(orgSlug, "finance.read");
  const sp = await searchParams;
  const lp = parseListParams(sp);
  const { from, to } = pageRange(lp);
  const method = typeof sp.method === "string" && (METHODS as readonly string[]).includes(sp.method) ? (sp.method as (typeof METHODS)[number]) : null;
  const supabase = await createClient();
  const t = await getTranslations();

  let query = supabase
    .from("payments")
    .select("id, number, amount, currency, method, paid_at, reference, invoice:invoices!inner(id, number, type), partner:partners!inner(name)", { count: "exact" })
    .eq("org_id", ctx.org.id)
    .order("paid_at", { ascending: false })
    .order("created_at", { ascending: false })
    .range(from, to);
  if (method) query = query.eq("method", method);
  if (lp.q) query = query.or(`number.ilike.${ilikePattern(lp.q)},reference.ilike.${ilikePattern(lp.q)}`);
  const { data, count, error } = await query;
  if (error) throw error;

  return (
    <div className="space-y-4">
      <PageHeader title={t("nav.payments")} />
      <TableToolbar showArchivedToggle={false}>
        <UrlSelect param="method" allLabel={t("invoices.allMethods")} options={METHODS.map((m) => ({ value: m, label: t(`paymentMethod.${m}`) }))} />
      </TableToolbar>
      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-40">{t("orders.number")}</TableHead>
              <TableHead className="w-28">{t("invoices.paidAt")}</TableHead>
              <TableHead>{t("returns.partner")}</TableHead>
              <TableHead className="w-40">{t("invoices.invoice")}</TableHead>
              <TableHead className="w-28">{t("invoices.method")}</TableHead>
              <TableHead>{t("invoices.reference")}</TableHead>
              <TableHead className="w-36 text-right">{t("invoices.amount")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.length === 0 && <TableRow><TableCell colSpan={7} className="h-24 text-center text-muted-foreground">{t("table.empty")}</TableCell></TableRow>}
            {data.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="font-mono text-xs font-medium">{r.number}</TableCell>
                <TableCell className="tabular-nums">{formatDate(r.paid_at)}</TableCell>
                <TableCell>{r.partner.name}</TableCell>
                <TableCell>
                  <Link href={`/${orgSlug}/invoices/${r.invoice.id}`} className="font-mono text-xs text-primary hover:underline">{r.invoice.number}</Link>
                  <Badge variant="outline" className="ml-2">{t(`invoiceType.${r.invoice.type}`)}</Badge>
                </TableCell>
                <TableCell>{t(`paymentMethod.${r.method}`)}</TableCell>
                <TableCell className="text-muted-foreground">{r.reference ?? "—"}</TableCell>
                <TableCell className={`text-right tabular-nums ${r.invoice.type === "sales" ? "text-success" : ""}`}>
                  {r.invoice.type === "sales" ? "+" : "−"}{formatMoney(r.amount, r.currency)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <TablePagination page={lp.page} size={lp.size} total={count ?? 0} />
    </div>
  );
}
