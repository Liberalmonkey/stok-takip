import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shell/page-header";
import { OrderDetailView } from "@/features/orders/components/order-detail";
import { OrderForm } from "@/features/orders/components/order-form";
import { getDefaultTaxRate, getOrder } from "@/features/orders/queries";
import { listPartnerOptions } from "@/features/partners/actions";
import { getWarehouseOptions } from "@/features/stock/queries";
import { requirePermission } from "@/lib/auth/require";
import { isoDateFromToday } from "@/lib/format";
import { draftLines } from "@/features/orders/draft-lines";

export default async function PurchaseOrderPage({ params }: PageProps<"/[orgSlug]/purchase-orders/[orderId]">) {
  const { orgSlug, orderId } = await params;
  const ctx = await requirePermission(orgSlug, "purchasing.read");
  const order = await getOrder(ctx.org.id, "purchase", orderId);
  if (!order) notFound();
  const canWrite = ctx.permissions.includes("purchasing.write");
  const [warehouses, t] = await Promise.all([getWarehouseOptions(ctx.org.id), getTranslations("orders")]);
  const editable = canWrite && order.status === "draft";
  const [partners, defaultTax] = editable
    ? await Promise.all([listPartnerOptions(ctx.org.id, "supplier"), getDefaultTaxRate(ctx.org.id)])
    : [[], 0];
  return (
    <div className="space-y-4">
      <PageHeader title={`${t("purchase")} ${order.number}`} description={order.partner_name} />
      <OrderDetailView
        orgSlug={orgSlug}
        order={order}
        locations={warehouses.find((w) => w.id === order.warehouse_id)?.locations ?? []}
        canWrite={canWrite}
        canFulfil={ctx.permissions.includes("stock.write")}
        canInvoice={ctx.permissions.includes("finance.write")}
        invoicing={ctx.features.invoicing}
      />
      {editable && (
        <OrderForm
          kind="purchase"
          orgSlug={orgSlug}
          orgId={ctx.org.id}
          partners={partners}
          warehouses={warehouses}
          baseCurrency={ctx.org.base_currency}
          defaultTax={defaultTax}
          today={isoDateFromToday()}
          initial={{
            id: order.id, partner_id: order.partner_id, warehouse_id: order.warehouse_id, currency: order.currency,
            exchange_rate: order.exchange_rate, order_date: order.order_date, due_date: order.due_date,
            reference: order.reference, notes: order.notes, lines: draftLines(order.lines),
          }}
        />
      )}
    </div>
  );
}
