import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shell/page-header";
import { OrdersView } from "@/features/orders/components/orders-view";
import { listOrders } from "@/features/orders/queries";
import { requirePermission } from "@/lib/auth/require";
import { parseListParams } from "@/lib/list-params";

export default async function SalesOrdersPage({ params, searchParams }: PageProps<"/[orgSlug]/sales-orders">) {
  const { orgSlug } = await params;
  const ctx = await requirePermission(orgSlug, "sales.read");
  const sp = await searchParams;
  const lp = parseListParams(sp, ["number", "order_date", "total"]);
  const status = typeof sp.status === "string" ? sp.status : null;
  const { rows, total } = await listOrders(ctx.org.id, "sales", lp, status);
  const t = await getTranslations("nav");
  return (
    <div className="space-y-4">
      <PageHeader title={t("salesOrders")} />
      <OrdersView kind="sales" orgSlug={orgSlug} rows={rows} total={total} page={lp.page} size={lp.size} canWrite={ctx.permissions.includes("sales.write")} />
    </div>
  );
}
