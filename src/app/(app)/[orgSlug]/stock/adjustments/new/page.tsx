import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shell/page-header";
import { StockDocumentForm } from "@/features/stock/components/stock-document-form";
import { getWarehouseOptions } from "@/features/stock/queries";
import { DOC_KINDS } from "@/features/stock/schemas";
import { requirePermission } from "@/lib/auth/require";

export default async function NewStockDocumentPage({ params, searchParams }: PageProps<"/[orgSlug]/stock/adjustments/new">) {
  const { orgSlug } = await params;
  const ctx = await requirePermission(orgSlug, "stock.write");
  const { kind } = await searchParams;
  const initialKind = typeof kind === "string" && (DOC_KINDS as readonly string[]).includes(kind)
    ? (kind as (typeof DOC_KINDS)[number])
    : "adjustment";
  const [warehouses, t] = await Promise.all([getWarehouseOptions(ctx.org.id), getTranslations("stock")]);
  return (
    <div className="space-y-4">
      <PageHeader title={t("newDocument")} />
      <StockDocumentForm orgSlug={orgSlug} orgId={ctx.org.id} warehouses={warehouses} initialKind={initialKind} />
    </div>
  );
}
