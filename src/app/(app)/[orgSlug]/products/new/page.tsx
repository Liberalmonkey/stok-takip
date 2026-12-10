import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shell/page-header";
import { ProductForm } from "@/features/catalog/components/product-form";
import { getProductFormOptions } from "@/features/catalog/queries";
import { getOrgContext } from "@/lib/auth/session";

export default async function NewProductPage({ params, searchParams }: PageProps<"/[orgSlug]/products/new">) {
  const { orgSlug } = await params;
  const { barcode } = await searchParams;
  const prefill = typeof barcode === "string" ? barcode.trim().slice(0, 128) : "";
  const ctx = await getOrgContext(orgSlug);
  const [options, t] = await Promise.all([getProductFormOptions(ctx.org.id), getTranslations("product")]);
  return (
    <div className="space-y-2">
      <PageHeader title={t("new")} />
      <ProductForm
        orgSlug={orgSlug}
        orgId={ctx.org.id}
        features={ctx.features}
        options={options}
        canWrite={ctx.permissions.includes("catalog.write")}
        prefillBarcode={prefill || undefined}
      />
    </div>
  );
}
