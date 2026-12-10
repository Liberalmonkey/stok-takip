import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shell/page-header";
import { TransferForm } from "@/features/stock/components/transfer-form";
import { getWarehouseOptions } from "@/features/stock/queries";
import { requirePermission } from "@/lib/auth/require";

export default async function NewTransferPage({ params }: PageProps<"/[orgSlug]/stock/transfers/new">) {
  const { orgSlug } = await params;
  const ctx = await requirePermission(orgSlug, "stock.write");
  const [warehouses, t] = await Promise.all([getWarehouseOptions(ctx.org.id), getTranslations("stock")]);
  return (
    <div className="space-y-4">
      <PageHeader title={t("newTransfer")} />
      <TransferForm orgSlug={orgSlug} orgId={ctx.org.id} warehouses={warehouses} multiWarehouse={warehouses.length > 1} />
    </div>
  );
}
