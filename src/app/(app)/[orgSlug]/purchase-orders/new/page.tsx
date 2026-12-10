import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shell/page-header";
import { OrderForm } from "@/features/orders/components/order-form";
import { getDefaultTaxRate } from "@/features/orders/queries";
import { listPartnerOptions } from "@/features/partners/actions";
import { getWarehouseOptions } from "@/features/stock/queries";
import { requirePermission } from "@/lib/auth/require";
import { isoDateFromToday } from "@/lib/format";

export default async function NewPurchaseOrderPage({ params }: PageProps<"/[orgSlug]/purchase-orders/new">) {
  const { orgSlug } = await params;
  const ctx = await requirePermission(orgSlug, "purchasing.write");
  const [partners, warehouses, defaultTax, t] = await Promise.all([
    listPartnerOptions(ctx.org.id, "supplier"),
    getWarehouseOptions(ctx.org.id),
    getDefaultTaxRate(ctx.org.id),
    getTranslations("orders"),
  ]);
  return (
    <div className="space-y-4">
      <PageHeader title={t("new_purchase")} />
      <OrderForm
        kind="purchase"
        orgSlug={orgSlug}
        orgId={ctx.org.id}
        partners={partners}
        warehouses={warehouses}
        baseCurrency={ctx.org.base_currency}
        defaultTax={defaultTax}
        today={isoDateFromToday()}
      />
    </div>
  );
}
