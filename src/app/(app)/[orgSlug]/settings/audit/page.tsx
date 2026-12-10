import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TablePagination } from "@/components/data-table/table-pagination";
import { UrlSelect } from "@/components/data-table/url-filters";
import { PageHeader } from "@/components/shell/page-header";
import { requirePermission } from "@/lib/auth/require";
import { addDays, formatDateTime, zonedDayStart } from "@/lib/format";
import { pageRange, parseListParams } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";
import { auditChanges, auditLabel, showValue } from "@/features/audit/diff";
import { RangeLinks } from "@/features/reports/components/range-links";
import { resolveRange } from "@/features/reports/range";

const TABLES = [
  "products", "product_variants", "product_barcodes", "partners", "purchase_orders", "goods_receipts", "sales_orders",
  "shipments", "returns", "invoices", "payments", "stock_documents", "stock_transfers", "stock_counts", "warehouses",
  "locations", "branches", "memberships", "custom_field_definitions", "organizations",
] as const;
const ACTIONS = ["INSERT", "UPDATE", "DELETE"] as const;
const TONE = { INSERT: "text-success", UPDATE: "text-info", DELETE: "text-destructive" } as const;

export default async function AuditPage({ params, searchParams }: PageProps<"/[orgSlug]/settings/audit">) {
  const { orgSlug } = await params;
  const ctx = await requirePermission(orgSlug, "audit.read");
  const sp = await searchParams;
  const lp = parseListParams(sp);
  const { from, to } = pageRange(lp);
  const range = resolveRange(sp, ctx.org.timezone);
  const table = (TABLES as readonly string[]).includes(String(sp.table)) ? String(sp.table) : null;
  const action = (ACTIONS as readonly string[]).includes(String(sp.action)) ? (String(sp.action) as (typeof ACTIONS)[number]) : null;
  const actor = typeof sp.actor === "string" && /^[0-9a-f-]{36}$/.test(sp.actor) ? sp.actor : null;
  const supabase = await createClient();
  const t = await getTranslations();

  let query = supabase
    .from("audit_logs")
    .select("id, at, actor_id, table_name, record_id, action, old_data, new_data", { count: "exact" })
    .eq("org_id", ctx.org.id)
    .gte("at", zonedDayStart(range.from, ctx.org.timezone))
    .lt("at", zonedDayStart(addDays(range.to, 1), ctx.org.timezone))
    .order("at", { ascending: false })
    .order("id", { ascending: false })
    .range(from, to);
  if (table) query = query.eq("table_name", table);
  if (action) query = query.eq("action", action);
  if (actor) query = query.eq("actor_id", actor);

  const [logs, members] = await Promise.all([
    query,
    supabase.from("memberships").select("user_id").eq("org_id", ctx.org.id),
  ]);
  if (logs.error) throw logs.error;
  if (members.error) throw members.error;
  const ids = members.data.map((m) => m.user_id);
  const { data: profiles, error: pErr } = await supabase.from("profiles").select("id, full_name").in("id", ids);
  if (pErr) throw pErr;
  const fullName = new Map(profiles.map((p) => [p.id, p.full_name]));
  const names = new Map(ids.map((id) => [id, fullName.get(id) || id.slice(0, 8)]));
  const keep: Record<string, string> = {};
  for (const k of ["table", "action", "actor"]) if (typeof sp[k] === "string") keep[k] = sp[k] as string;

  return (
    <div className="space-y-4">
      <PageHeader title={t("nav.auditLog")} description={t("audit.description")} />
      <div className="flex flex-wrap items-center gap-2">
        <UrlSelect param="table" className="w-52" allLabel={t("audit.allTables")}
          options={TABLES.map((v) => ({ value: v, label: t(`audit.table.${v}`) }))} />
        <UrlSelect param="action" className="w-40" allLabel={t("audit.allActions")}
          options={ACTIONS.map((v) => ({ value: v, label: t(`audit.action.${v}`) }))} />
        <UrlSelect param="actor" className="w-48" allLabel={t("audit.allUsers")}
          options={[...names].map(([id, name]) => ({ value: id, label: name }))} />
        <div className="ml-auto"><RangeLinks path={`/${orgSlug}/settings/audit`} range={range} params={keep} /></div>
      </div>
      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-36">{t("io.col.performed_at")}</TableHead>
              <TableHead className="w-40">{t("io.col.performed_by_name")}</TableHead>
              <TableHead className="w-28">{t("audit.actionCol")}</TableHead>
              <TableHead className="w-48">{t("audit.tableCol")}</TableHead>
              <TableHead>{t("audit.changes")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {logs.data.length === 0 && <TableRow><TableCell colSpan={5} className="h-24 text-center text-muted-foreground">{t("table.empty")}</TableCell></TableRow>}
            {logs.data.map((r) => {
              const changes = auditChanges(r.old_data, r.new_data);
              const label = auditLabel(r.old_data, r.new_data);
              const act = r.action as (typeof ACTIONS)[number];
              return (
                <TableRow key={r.id} className="align-top">
                  <TableCell className="tabular-nums">{formatDateTime(r.at)}</TableCell>
                  <TableCell>{r.actor_id ? (names.get(r.actor_id) ?? r.actor_id.slice(0, 8)) : t("audit.system")}</TableCell>
                  <TableCell><Badge variant="outline" className={TONE[act]}>{t(`audit.action.${act}`)}</Badge></TableCell>
                  <TableCell>
                    <div>{(TABLES as readonly string[]).includes(r.table_name) ? t(`audit.table.${r.table_name as (typeof TABLES)[number]}`) : r.table_name}</div>
                    {label && <div className="font-mono text-xs text-muted-foreground">{label}</div>}
                  </TableCell>
                  <TableCell className="whitespace-normal">
                    {act === "UPDATE" ? (
                      <ul className="space-y-0.5 text-xs">
                        {changes.slice(0, 6).map((c) => (
                          <li key={c.field} className="break-all">
                            <span className="font-mono text-muted-foreground">{c.field}</span>{": "}
                            <span className="text-destructive line-through">{showValue(c.before)}</span>{" → "}
                            <span className="text-success">{showValue(c.after)}</span>
                          </li>
                        ))}
                        {changes.length > 6 && <li className="text-muted-foreground">{t("audit.more", { count: changes.length - 6 })}</li>}
                        {changes.length === 0 && <li className="text-muted-foreground">—</li>}
                      </ul>
                    ) : (
                      <details className="text-xs">
                        <summary className="cursor-pointer text-muted-foreground">{t("audit.fields", { count: changes.length })}</summary>
                        <pre className="mt-1 max-h-60 overflow-auto rounded bg-muted p-2 font-mono text-[11px] whitespace-pre-wrap break-all">
                          {JSON.stringify(act === "DELETE" ? r.old_data : r.new_data, null, 2)}
                        </pre>
                      </details>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      <TablePagination page={lp.page} size={lp.size} total={logs.count ?? 0} />
    </div>
  );
}
