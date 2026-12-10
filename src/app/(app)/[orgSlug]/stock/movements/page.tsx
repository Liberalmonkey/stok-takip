import { getTranslations } from "next-intl/server";
import { TablePagination } from "@/components/data-table/table-pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { UrlSelect } from "@/components/data-table/url-filters";
import { PageHeader } from "@/components/shell/page-header";
import { MovementsView, type MovementRow } from "@/features/stock/components/movements-view";
import { getWarehouseOptions } from "@/features/stock/queries";
import { MOVEMENT_TYPES } from "@/features/stock/schemas";
import { requirePermission } from "@/lib/auth/require";
import { ilikePattern, pageRange, parseListParams } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

export default async function MovementsPage({ params, searchParams }: PageProps<"/[orgSlug]/stock/movements">) {
  const { orgSlug } = await params;
  const ctx = await requirePermission(orgSlug, "stock.read");
  const sp = await searchParams;
  const lp = parseListParams(sp, ["performed_at"]);
  const { from, to } = pageRange(lp);
  const wh = typeof sp.wh === "string" ? sp.wh : null;
  const type = typeof sp.type === "string" && (MOVEMENT_TYPES as readonly string[]).includes(sp.type) ? sp.type : null;
  const variant = typeof sp.variant === "string" ? sp.variant : null;
  const supabase = await createClient();
  const [warehouses, t] = await Promise.all([getWarehouseOptions(ctx.org.id), getTranslations()]);

  let query = supabase
    .from("v_stock_movements")
    .select(
      "id, movement_type, source_doc_type, performed_at, product_name, sku, variant_name, warehouse_code, location_code, lot_no, serial_no, qty, unit_cost, total_cost, currency, source_number, reason_code, note, performed_by_name, is_reversed",
      { count: "exact" },
    )
    .eq("org_id", ctx.org.id)
    .order("performed_at", { ascending: lp.sort === "performed_at" && lp.dir === "asc" })
    .order("id")
    .range(from, to);
  if (wh) query = query.eq("warehouse_id", wh);
  if (type) query = query.eq("movement_type", type as (typeof MOVEMENT_TYPES)[number]);
  if (variant) query = query.eq("variant_id", variant);
  if (lp.q) {
    const p = ilikePattern(lp.q);
    query = query.or(`product_name.ilike.${p},sku.ilike.${p},source_number.ilike.${p},lot_no.ilike.${p},serial_no.ilike.${p}`);
  }
  const { data, count, error } = await query;
  if (error) throw error;

  const rows = (data ?? []).map((r) => ({
    ...r, qty: Number(r.qty), unit_cost: Number(r.unit_cost), total_cost: Number(r.total_cost),
  })) as MovementRow[];

  return (
    <div className="space-y-4">
      <PageHeader title={t("nav.movements")} />
      <TableToolbar showArchivedToggle={false}>
        <UrlSelect param="wh" allLabel={t("stock.allWarehouses")} options={warehouses.map((w) => ({ value: w.id, label: `${w.code} — ${w.name}` }))} />
        <UrlSelect param="type" allLabel={t("stock.allTypes")} options={MOVEMENT_TYPES.map((m) => ({ value: m, label: t(`movementType.${m}`) }))} />
      </TableToolbar>
      <MovementsView rows={rows} canWrite={ctx.permissions.includes("stock.write")} />
      <TablePagination page={lp.page} size={lp.size} total={count ?? 0} />
    </div>
  );
}
