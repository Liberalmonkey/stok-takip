import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/shell/page-header";
import { ProductForm } from "@/features/catalog/components/product-form";
import { ProductMedia } from "@/features/catalog/components/product-media";
import type { ProductInput } from "@/features/catalog/product-schema";
import { getProductFormOptions } from "@/features/catalog/queries";
import { getOrgContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export default async function EditProductPage({ params }: PageProps<"/[orgSlug]/products/[productId]">) {
  const { orgSlug, productId } = await params;
  const ctx = await getOrgContext(orgSlug);
  const supabase = await createClient();

  const [{ data: p, error }, options, t] = await Promise.all([
    supabase
      .from("products")
      .select(
        `*, product_variants(id, sku, name, option_values, cost_price, sale_price, reorder_point, reorder_qty,
           is_default, sort, archived_at, created_at, product_barcodes(barcode, symbology, pack_qty, is_primary)),
         product_media(id, storage_path, sort)`,
      )
      .eq("org_id", ctx.org.id)
      .eq("id", productId)
      .maybeSingle(),
    getProductFormOptions(ctx.org.id),
    getTranslations("product"),
  ]);
  if (error) throw error;
  if (!p) notFound();

  const media = [...p.product_media].sort((a, b) => a.sort - b.sort);
  const signed = media.length
    ? (await supabase.storage.from("product-media").createSignedUrls(media.map((m) => m.storage_path), 3600)).data ?? []
    : [];

  const initial: ProductInput = {
    id: p.id,
    org_id: p.org_id,
    name: p.name,
    description: p.description ?? "",
    type: p.type,
    category_id: p.category_id,
    brand_id: p.brand_id,
    base_uom_id: p.base_uom_id,
    tax_rate_id: p.tax_rate_id,
    tracking: p.tracking,
    track_expiry: p.track_expiry,
    is_active: p.is_active,
    attributes: (p.attributes as ProductInput["attributes"]) ?? [],
    custom: (p.custom as Record<string, unknown>) ?? {},
    variants: p.product_variants
      .filter((v) => !v.archived_at)
      .sort((a, b) => a.sort - b.sort || a.created_at.localeCompare(b.created_at))
      .map((v) => ({
        id: v.id,
        sku: v.sku,
        name: v.name ?? "",
        option_values: (v.option_values as Record<string, string>) ?? {},
        cost_price: Number(v.cost_price),
        sale_price: Number(v.sale_price),
        reorder_point: Number(v.reorder_point),
        reorder_qty: Number(v.reorder_qty),
        is_default: v.is_default,
        barcodes: [...v.product_barcodes]
          .sort((a, b) => Number(b.is_primary) - Number(a.is_primary))
          .map((b) => ({ barcode: b.barcode, symbology: b.symbology, pack_qty: Number(b.pack_qty) })),
      })),
  };

  const canWrite = ctx.permissions.includes("catalog.write");
  return (
    <div className="space-y-2">
      <PageHeader
        title={p.name}
        description={t("editTitle")}
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link href={`/${orgSlug}/products/${p.id}/labels`}><Printer className="size-4" />{t("printLabels")}</Link>
          </Button>
        }
      />
      <div className="grid gap-4">
        <ProductForm
          orgSlug={orgSlug}
          orgId={ctx.org.id}
          features={ctx.features}
          options={options}
          initial={initial}
          canWrite={canWrite}
        />
        <div className="xl:max-w-[calc(100%-336px)]">
          <ProductMedia
            orgId={ctx.org.id}
            productId={p.id}
            canWrite={canWrite}
            items={media.map((m) => ({ id: m.id, url: signed.find((s) => s.path === m.storage_path)?.signedUrl ?? null }))}
          />
        </div>
      </div>
    </div>
  );
}
