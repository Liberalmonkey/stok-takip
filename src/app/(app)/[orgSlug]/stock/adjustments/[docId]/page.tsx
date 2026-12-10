import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/shell/page-header";
import { requirePermission } from "@/lib/auth/require";
import { formatDateTime, formatMoney, formatQty } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export default async function StockDocumentPage({ params }: PageProps<"/[orgSlug]/stock/adjustments/[docId]">) {
  const { orgSlug, docId } = await params;
  const ctx = await requirePermission(orgSlug, "stock.read");
  const supabase = await createClient();
  const { data: doc, error } = await supabase
    .from("stock_documents")
    .select(`id, number, kind, posted_at, reason_code, note, warehouse:warehouses(code, name),
      stock_document_lines(id, line_no, qty, unit_cost, total_cost, serial_nos,
        variant:product_variants(sku, name, product:products(name)), location:locations(code), lot:lots(lot_no, expiry_date))`)
    .eq("org_id", ctx.org.id)
    .eq("id", docId)
    .maybeSingle();
  if (error) throw error;
  if (!doc) notFound();
  const t = await getTranslations();
  const cur = ctx.org.base_currency;
  const lines = [...doc.stock_document_lines].sort((a, b) => a.line_no - b.line_no);
  const total = lines.reduce((s, l) => s + Number(l.total_cost), 0);

  return (
    <div className="space-y-4">
      <PageHeader
        title={doc.number}
        description={`${t(`docKind.${doc.kind}`)} · ${doc.warehouse?.code} — ${doc.warehouse?.name} · ${formatDateTime(doc.posted_at)}`}
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link href={`/${orgSlug}/stock/movements?q=${encodeURIComponent(doc.number)}`}>{t("stock.showMovements")}</Link>
          </Button>
        }
      />
      {(doc.reason_code || doc.note) && (
        <Card className="py-3"><CardContent className="px-4 text-sm">
          {doc.reason_code && <Badge variant="secondary" className="mr-2">{t(`adjustReason.${doc.reason_code}` as never)}</Badge>}
          {doc.note}
        </CardContent></Card>
      )}
      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">#</TableHead>
              <TableHead>{t("fields.name")}</TableHead>
              <TableHead className="w-28">{t("stock.location")}</TableHead>
              <TableHead className="w-40">{t("stock.lot")}</TableHead>
              <TableHead className="w-24 text-right">{t("stock.qty")}</TableHead>
              <TableHead className="w-28 text-right">{t("stock.unitCost")}</TableHead>
              <TableHead className="w-32 text-right">{t("stock.value")}</TableHead>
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
                <TableCell className="font-mono text-xs">{l.location?.code}</TableCell>
                <TableCell className="text-xs">{l.lot?.lot_no}{l.lot?.expiry_date ? ` · ${l.lot.expiry_date}` : ""}</TableCell>
                <TableCell className={`text-right tabular-nums ${Number(l.qty) > 0 ? "text-success" : "text-destructive"}`}>{Number(l.qty) > 0 ? "+" : ""}{formatQty(l.qty, 4)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatMoney(l.unit_cost, cur)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatMoney(l.total_cost, cur)}</TableCell>
              </TableRow>
            ))}
            <TableRow>
              <TableCell colSpan={6} className="text-right font-medium">{t("stock.total")}</TableCell>
              <TableCell className="text-right font-medium tabular-nums">{formatMoney(total, cur)}</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
