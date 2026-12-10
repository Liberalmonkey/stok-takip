import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/shell/page-header";
import { CountSheet, type CountLine } from "@/features/stock/components/count-sheet";
import { getWarehouseOptions } from "@/features/stock/queries";
import { requirePermission } from "@/lib/auth/require";
import { formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export default async function CountPage({ params }: PageProps<"/[orgSlug]/stock/counts/[countId]">) {
  const { orgSlug, countId } = await params;
  const ctx = await requirePermission(orgSlug, "stock.read");
  const supabase = await createClient();
  const { data: c, error } = await supabase
    .from("stock_counts")
    .select(`id, number, status, note, created_at, posted_at, warehouse_id, warehouse:warehouses(code, name),
      stock_count_lines(id, snapshot_qty, counted_qty, posted_variance,
        variant:product_variants(sku, name, product:products(name, uom:uoms!products_base_uom_id_fkey(code))),
        location:locations(code), lot:lots(lot_no))`)
    .eq("org_id", ctx.org.id)
    .eq("id", countId)
    .maybeSingle();
  if (error) throw error;
  if (!c) notFound();
  const [t, warehouses] = await Promise.all([getTranslations(), getWarehouseOptions(ctx.org.id)]);
  const lines: CountLine[] = c.stock_count_lines
    .map((l) => ({
      id: l.id,
      product_name: l.variant?.product?.name ?? "",
      variant_name: l.variant?.name ?? null,
      sku: l.variant?.sku ?? "",
      location_code: l.location?.code ?? "",
      lot_no: l.lot?.lot_no ?? null,
      snapshot_qty: Number(l.snapshot_qty),
      counted_qty: l.counted_qty == null ? null : Number(l.counted_qty),
      posted_variance: l.posted_variance == null ? null : Number(l.posted_variance),
      uom_code: l.variant?.product?.uom?.code ?? "",
    }))
    .sort((a, b) => a.location_code.localeCompare(b.location_code, "tr") || a.product_name.localeCompare(b.product_name, "tr"));
  const locations = warehouses.find((w) => w.id === c.warehouse_id)?.locations ?? [];

  return (
    <div className="space-y-4">
      <PageHeader
        title={c.number}
        description={`${c.warehouse?.code} — ${c.warehouse?.name} · ${formatDateTime(c.posted_at ?? c.created_at)}${c.note ? ` · ${c.note}` : ""}`}
        actions={<Badge variant="secondary">{t(`countStatus.${c.status}`)}</Badge>}
      />
      <CountSheet countId={c.id} orgId={ctx.org.id} status={c.status} lines={lines} locations={locations}
        canWrite={ctx.permissions.includes("stock.write")} />
    </div>
  );
}
