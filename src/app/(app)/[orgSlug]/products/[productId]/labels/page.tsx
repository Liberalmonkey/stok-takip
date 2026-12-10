import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shell/page-header";
import { LabelSheet, type LabelItem } from "@/features/catalog/components/label-sheet";
import { barcodeSvg } from "@/features/catalog/label-svg";
import { getOrgContext } from "@/lib/auth/session";
import { formatMoney } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export default async function LabelsPage({ params }: PageProps<"/[orgSlug]/products/[productId]/labels">) {
  const { orgSlug, productId } = await params;
  const ctx = await getOrgContext(orgSlug);
  const supabase = await createClient();
  const { data: p, error } = await supabase
    .from("products")
    .select("id, name, product_variants(id, sku, name, option_values, sale_price, archived_at, product_barcodes(barcode, symbology, is_primary))")
    .eq("org_id", ctx.org.id)
    .eq("id", productId)
    .maybeSingle();
  if (error) throw error;
  if (!p) notFound();

  const items: LabelItem[] = p.product_variants
    .filter((v) => !v.archived_at)
    .map((v) => {
      const bc = v.product_barcodes.find((b) => b.is_primary) ?? v.product_barcodes[0];
      const opts = Object.values((v.option_values as Record<string, string>) ?? {}).join(" / ");
      return {
        key: v.id,
        title: p.name,
        subtitle: [opts || v.name, v.sku].filter(Boolean).join(" · "),
        price: formatMoney(v.sale_price, ctx.org.base_currency),
        code: bc?.barcode ?? v.sku,
        // Fall back to a Code 128 of the SKU when no barcode is defined.
        svg: bc ? barcodeSvg(bc.barcode, bc.symbology) : barcodeSvg(v.sku, "code128"),
      };
    });

  const t = await getTranslations("product");
  return (
    <div className="space-y-4">
      <div className="print:hidden"><PageHeader title={t("printLabels")} description={p.name} /></div>
      <LabelSheet items={items} />
    </div>
  );
}
