import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/shell/page-header";
import { TransferActions } from "@/features/stock/components/transfer-actions";
import { requirePermission } from "@/lib/auth/require";
import { formatDateTime, formatMoney, formatQty } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export default async function TransferPage({ params }: PageProps<"/[orgSlug]/stock/transfers/[transferId]">) {
  const { orgSlug, transferId } = await params;
  const ctx = await requirePermission(orgSlug, "stock.read");
  const supabase = await createClient();
  const { data: tr, error } = await supabase
    .from("stock_transfers")
    .select(`id, number, status, note, created_at, dispatched_at, received_at,
      from:warehouses!stock_transfers_from_warehouse_id_fkey(code, name), to:warehouses!stock_transfers_to_warehouse_id_fkey(code, name),
      stock_transfer_lines(id, line_no, qty, unit_cost, serial_nos,
        variant:product_variants(sku, name, product:products(name)),
        from_loc:locations!stock_transfer_lines_from_location_id_fkey(code),
        to_loc:locations!stock_transfer_lines_to_location_id_fkey(code), lot:lots(lot_no))`)
    .eq("org_id", ctx.org.id)
    .eq("id", transferId)
    .maybeSingle();
  if (error) throw error;
  if (!tr) notFound();
  const t = await getTranslations();
  const lines = [...tr.stock_transfer_lines].sort((a, b) => a.line_no - b.line_no);
  const timeline = [
    [t("stock.created"), tr.created_at], [t("transferStatus.in_transit"), tr.dispatched_at], [t("transferStatus.received"), tr.received_at],
  ].filter(([, d]) => d) as [string, string][];

  return (
    <div className="space-y-4">
      <PageHeader
        title={tr.number}
        description={`${tr.from?.code} — ${tr.from?.name} → ${tr.to?.code} — ${tr.to?.name}`}
        actions={<>
          <Badge variant="secondary">{t(`transferStatus.${tr.status}`)}</Badge>
          {ctx.permissions.includes("stock.write") && <TransferActions id={tr.id} status={tr.status} />}
        </>}
      />
      <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
        {timeline.map(([label, d]) => <span key={label}>{label}: <span className="tabular-nums text-foreground">{formatDateTime(d)}</span></span>)}
        {tr.note && <span>{tr.note}</span>}
      </div>
      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">#</TableHead>
              <TableHead>{t("fields.name")}</TableHead>
              <TableHead className="w-40">{t("stock.route")}</TableHead>
              <TableHead className="w-32">{t("stock.lot")}</TableHead>
              <TableHead className="w-24 text-right">{t("stock.qty")}</TableHead>
              <TableHead className="w-28 text-right">{t("stock.unitCost")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {lines.map((l) => (
              <TableRow key={l.id}>
                <TableCell className="text-muted-foreground">{l.line_no}</TableCell>
                <TableCell>
                  <div className="font-medium">{l.variant?.product?.name}{l.variant?.name ? ` · ${l.variant.name}` : ""}</div>
                  <div className="font-mono text-xs text-muted-foreground">{l.variant?.sku}{l.serial_nos?.length ? ` · SN ${l.serial_nos.join(", ")}` : ""}</div>
                </TableCell>
                <TableCell className="font-mono text-xs">{l.from_loc?.code} → {l.to_loc?.code}</TableCell>
                <TableCell className="text-xs">{l.lot?.lot_no}</TableCell>
                <TableCell className="text-right tabular-nums">{formatQty(l.qty, 4)}</TableCell>
                <TableCell className="text-right tabular-nums">{l.unit_cost == null ? "—" : formatMoney(l.unit_cost, ctx.org.base_currency)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
