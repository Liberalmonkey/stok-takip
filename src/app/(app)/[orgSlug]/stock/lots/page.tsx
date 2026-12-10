import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { UrlSelect } from "@/components/data-table/url-filters";
import { PageHeader } from "@/components/shell/page-header";
import { requirePermission } from "@/lib/auth/require";
import { formatDate, formatQty, isoDateFromToday } from "@/lib/format";
import { ilikePattern } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

const WINDOWS = ["7", "30", "90"] as const;

export default async function LotsPage({ params, searchParams }: PageProps<"/[orgSlug]/stock/lots">) {
  const { orgSlug } = await params;
  const ctx = await requirePermission(orgSlug, "stock.read");
  const sp = await searchParams;
  const tab = sp.tab === "serials" ? "serials" : "lots";
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 100) : "";
  const win = typeof sp.exp === "string" && (WINDOWS as readonly string[]).includes(sp.exp) ? Number(sp.exp) : null;
  const supabase = await createClient();
  const t = await getTranslations();
  const today = isoDateFromToday();

  const tabs = (
    <UrlSelect param="tab" className="w-36" options={[
      { value: "lots", label: t("stock.lots") },
      { value: "serials", label: t("stock.serials") },
    ]} />
  );

  if (tab === "serials") {
    let query = supabase
      .from("serials")
      .select("id, serial_no, status, updated_at, location:locations(code, warehouse:warehouses(code)), variant:product_variants(sku, name, product:products(id, name))")
      .eq("org_id", ctx.org.id)
      .order("updated_at", { ascending: false })
      .limit(200);
    if (q) query = query.ilike("serial_no", ilikePattern(q));
    const { data, error } = await query;
    if (error) throw error;
    return (
      <div className="space-y-4">
        <PageHeader title={t("nav.lots")} />
        <TableToolbar showArchivedToggle={false}>{tabs}</TableToolbar>
        <div className="rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-48">{t("stock.serialNo")}</TableHead>
                <TableHead>{t("fields.name")}</TableHead>
                <TableHead className="w-32">{t("fields.type")}</TableHead>
                <TableHead className="w-36">{t("stock.location")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.length === 0 && <TableRow><TableCell colSpan={4} className="h-24 text-center text-muted-foreground">{t("table.empty")}</TableCell></TableRow>}
              {data.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-mono text-xs">{s.serial_no}</TableCell>
                  <TableCell>
                    <Link href={`/${orgSlug}/products/${s.variant?.product?.id}`} className="hover:underline">{s.variant?.product?.name}{s.variant?.name ? ` · ${s.variant.name}` : ""}</Link>
                    <div className="font-mono text-xs text-muted-foreground">{s.variant?.sku}</div>
                  </TableCell>
                  <TableCell><Badge variant={s.status === "in_stock" ? "secondary" : "outline"}>{t(`serialStatus.${s.status}`)}</Badge></TableCell>
                  <TableCell className="font-mono text-xs">{s.status === "in_stock" ? `${s.location?.warehouse?.code} / ${s.location?.code}` : "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    );
  }

  // Lots with stock, earliest expiry first (FEFO view).
  let query = supabase
    .from("v_stock_on_hand")
    .select("id, product_id, product_name, sku, variant_name, warehouse_code, location_code, lot_no, expiry_date, on_hand, uom_code")
    .eq("org_id", ctx.org.id)
    .not("lot_id", "is", null)
    .gt("on_hand", 0)
    .order("expiry_date", { ascending: true, nullsFirst: false })
    .limit(300);
  if (q) query = query.or(`lot_no.ilike.${ilikePattern(q)},product_name.ilike.${ilikePattern(q)},sku.ilike.${ilikePattern(q)}`);
  if (win) {
    const until = isoDateFromToday(win);
    query = query.lte("expiry_date", until);
  }
  const { data, error } = await query;
  if (error) throw error;

  return (
    <div className="space-y-4">
      <PageHeader title={t("nav.lots")} description={t("stock.lotsHint")} />
      <TableToolbar showArchivedToggle={false}>
        {tabs}
        <UrlSelect param="exp" allLabel={t("stock.allExpiry")} className="w-48"
          options={WINDOWS.map((w) => ({ value: w, label: t("stock.expiringIn", { days: w }) }))} />
      </TableToolbar>
      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-36">{t("stock.lotNo")}</TableHead>
              <TableHead>{t("fields.name")}</TableHead>
              <TableHead className="w-32">{t("stock.location")}</TableHead>
              <TableHead className="w-36">{t("stock.expiry")}</TableHead>
              <TableHead className="w-28 text-right">{t("stock.onHand")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.length === 0 && <TableRow><TableCell colSpan={5} className="h-24 text-center text-muted-foreground">{t("table.empty")}</TableCell></TableRow>}
            {data.map((r) => {
              const expired = !!r.expiry_date && r.expiry_date < today;
              const days = r.expiry_date ? Math.ceil((Date.parse(r.expiry_date) - Date.parse(today)) / 86_400_000) : null;
              return (
                <TableRow key={r.id}>
                  <TableCell className="font-mono text-xs font-medium">{r.lot_no}</TableCell>
                  <TableCell>
                    <Link href={`/${orgSlug}/products/${r.product_id}`} className="hover:underline">{r.product_name}{r.variant_name ? ` · ${r.variant_name}` : ""}</Link>
                    <div className="font-mono text-xs text-muted-foreground">{r.sku}</div>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{r.warehouse_code} / {r.location_code}</TableCell>
                  <TableCell className="text-xs">
                    {formatDate(r.expiry_date)}
                    {days != null && (
                      <Badge variant={expired ? "destructive" : days <= 30 ? "default" : "outline"} className="ml-1">
                        {expired ? t("stock.expired") : t("stock.daysLeft", { days })}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatQty(r.on_hand, 4)} <span className="text-xs text-muted-foreground">{r.uom_code}</span></TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
