import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shell/page-header";
import { PartnersView } from "@/features/partners/components/partners-view";
import { listPartners } from "@/features/partners/queries";
import { requirePermission } from "@/lib/auth/require";
import { parseListParams } from "@/lib/list-params";

export default async function CustomersPage({ params, searchParams }: PageProps<"/[orgSlug]/customers">) {
  const { orgSlug } = await params;
  const ctx = await requirePermission(orgSlug, "sales.read");
  const lp = parseListParams(await searchParams, ["name", "code"]);
  const { rows, total } = await listPartners(ctx.org.id, "customer", lp);
  const t = await getTranslations("nav");
  return (
    <div className="space-y-4">
      <PageHeader title={t("customers")} />
      <PartnersView
        orgId={ctx.org.id}
        role="customer"
        currency={ctx.org.base_currency}
        rows={rows}
        total={total}
        page={lp.page}
        size={lp.size}
        canWrite={ctx.permissions.includes("sales.write")}
      />
    </div>
  );
}
