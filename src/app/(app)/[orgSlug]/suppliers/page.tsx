import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shell/page-header";
import { PartnersView } from "@/features/partners/components/partners-view";
import { listPartners } from "@/features/partners/queries";
import { requirePermission } from "@/lib/auth/require";
import { parseListParams } from "@/lib/list-params";

export default async function SuppliersPage({ params, searchParams }: PageProps<"/[orgSlug]/suppliers">) {
  const { orgSlug } = await params;
  const ctx = await requirePermission(orgSlug, "purchasing.read");
  const lp = parseListParams(await searchParams, ["name", "code"]);
  const { rows, total } = await listPartners(ctx.org.id, "supplier", lp);
  const t = await getTranslations("nav");
  return (
    <div className="space-y-4">
      <PageHeader title={t("suppliers")} />
      <PartnersView
        orgId={ctx.org.id}
        role="supplier"
        currency={ctx.org.base_currency}
        rows={rows}
        total={total}
        page={lp.page}
        size={lp.size}
        canWrite={ctx.permissions.includes("purchasing.write")}
      />
    </div>
  );
}
