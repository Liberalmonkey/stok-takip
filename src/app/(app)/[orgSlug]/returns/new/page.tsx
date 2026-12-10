import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shell/page-header";
import { listPartnerOptions } from "@/features/partners/actions";
import { ReturnForm } from "@/features/returns/components/return-form";
import { getWarehouseOptions } from "@/features/stock/queries";
import { requirePermission } from "@/lib/auth/require";

export default async function NewReturnPage({ params }: PageProps<"/[orgSlug]/returns/new">) {
  const { orgSlug } = await params;
  const ctx = await requirePermission(orgSlug, "stock.write");
  const allowCustomer = ctx.permissions.includes("sales.read");
  const allowSupplier = ctx.permissions.includes("purchasing.read");
  if (!allowCustomer && !allowSupplier) notFound();
  const [customers, suppliers, warehouses, t] = await Promise.all([
    allowCustomer ? listPartnerOptions(ctx.org.id, "customer") : [],
    allowSupplier ? listPartnerOptions(ctx.org.id, "supplier") : [],
    getWarehouseOptions(ctx.org.id),
    getTranslations("returns"),
  ]);
  return (
    <div className="space-y-4">
      <PageHeader title={t("new")} />
      <ReturnForm
        orgSlug={orgSlug}
        orgId={ctx.org.id}
        customers={customers}
        suppliers={suppliers}
        warehouses={warehouses}
        allowCustomer={allowCustomer}
        allowSupplier={allowSupplier}
      />
    </div>
  );
}
