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
import { InvoiceStatusBadge } from "@/features/invoices/components/invoice-status-badge";
import { requirePermission } from "@/lib/auth/require";
import { formatDate, formatMoney, isoDateFromToday } from "@/lib/format";
import { ilikePattern, pageRange, parseListParams } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

const TYPES = ["sales", "purchase"] as const;
const STATUSES = ["draft", "issued", "partially_paid", "paid", "void"] as const;

export default async function InvoicesPage({ params, searchParams }: PageProps<"/[orgSlug]/invoices">) {
  const { orgSlug } = await params;
  const ctx = await requirePermission(orgSlug, "finance.read");
  const sp = await searchParams;
  const lp = parseListParams(sp);
  const { from, to } = pageRange(lp);
  const type = typeof sp.type === "string" && (TYPES as readonly string[]).includes(sp.type) ? (sp.type as (typeof TYPES)[number]) : null;
  const status = typeof sp.status === "string" ? sp.status : null;
  const today = isoDateFromToday();
  const supabase = await createClient();
  const t = await getTranslations();

  let query = supabase
    .from("invoices")
    .select("id, type, number, status, issue_date, due_date, currency, total, paid_total, partner:partners!inner(name)", { count: "exact" })
    .eq("org_id", ctx.org.id)
    .order("issue_date", { ascending: false })
    .order("number", { ascending: false })
    .range(from, to);
  if (type) query = query.eq("type", type);
  if (status === "open") query = query.in("status", ["issued", "partially_paid"]);
  else if (status === "overdue") query = query.in("status", ["issued", "partially_paid"]).lt("due_date", today);
  else if (status && (STATUSES as readonly string[]).includes(status)) query = query.eq("status", status as (typeof STATUSES)[number]);
  if (lp.q) query = query.or(`number.ilike.${ilikePattern(lp.q)},partner_ref.ilike.${ilikePattern(lp.q)}`);
  const { data, count, error } = await query;
  if (error) throw error;
  const canWrite = ctx.permissions.includes("finance.write");

  return (
    <div className="space-y-4">
      <PageHeader title={t("nav.invoices")} />
      <TableToolbar showArchivedToggle={false}>
        <UrlSelect param="type" allLabel={t("invoices.allTypes")} options={TYPES.map((v) => ({ value: v, label: t(`invoiceType.${v}`) }))} />
        <UrlSelect
          param="status"
          allLabel={t("orders.allStatuses")}
          options={[
            { value: "open", label: t("invoices.open") },
            { value: "overdue", label: t("invoices.overdue") },
            ...STATUSES.map((s) => ({ value: s, label: t(`invoiceStatus.${s}`) })),
          ]}
        />
        {canWrite && (
          <>
            <Button size="sm" variant="outline" asChild><Link href={`/${orgSlug}/invoices/new?type=purchase`}><Plus className="size-4" />{t("invoices.newPurchase")}</Link></Button>
            <Button size="sm" asChild><Link href={`/${orgSlug}/invoices/new?type=sales`}><Plus className="size-4" />{t("invoices.newSales")}</Link></Button>
          </>
        )}
      </TableToolbar>
      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-40">{t("orders.number")}</TableHead>
              <TableHead className="w-28">{t("fields.type")}</TableHead>
              <TableHead>{t("returns.partner")}</TableHead>
              <TableHead className="w-28">{t("invoices.issueDate")}</TableHead>
              <TableHead className="w-28">{t("invoices.dueDate")}</TableHead>
              <TableHead className="w-32">{t("orders.status")}</TableHead>
              <TableHead className="w-36 text-right">{t("orders.total")}</TableHead>
              <TableHead className="w-36 text-right">{t("invoices.balance")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.length === 0 && <TableRow><TableCell colSpan={8} className="h-24 text-center text-muted-foreground">{t("table.empty")}</TableCell></TableRow>}
            {data.map((r) => {
              const balance = Number(r.total) - Number(r.paid_total);
              const overdue = ["issued", "partially_paid"].includes(r.status) && r.due_date != null && r.due_date < today;
              return (
                <TableRow key={r.id}>
                  <TableCell><Link href={`/${orgSlug}/invoices/${r.id}`} className="font-mono text-xs font-medium text-primary hover:underline">{r.number}</Link></TableCell>
                  <TableCell><Badge variant="outline">{t(`invoiceType.${r.type}`)}</Badge></TableCell>
                  <TableCell>{r.partner.name}</TableCell>
                  <TableCell className="tabular-nums">{formatDate(r.issue_date)}</TableCell>
                  <TableCell className={`tabular-nums ${overdue ? "text-destructive" : ""}`}>{r.due_date ? formatDate(r.due_date) : "—"}</TableCell>
                  <TableCell><InvoiceStatusBadge status={r.status} /></TableCell>
                  <TableCell className="text-right tabular-nums">{formatMoney(r.total, r.currency)}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.status === "void" ? "—" : formatMoney(balance, r.currency)}</TableCell>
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
