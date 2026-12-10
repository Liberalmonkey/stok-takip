import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shell/page-header";
import { requirePermission } from "@/lib/auth/require";
import { ModulesForm } from "@/features/settings/components/modules-form";

export default async function ModulesPage({ params }: PageProps<"/[orgSlug]/settings/modules">) {
  const { orgSlug } = await params;
  const ctx = await requirePermission(orgSlug, "settings.manage");
  const t = await getTranslations();
  return (
    <div className="space-y-4">
      <PageHeader title={t("nav.modules")} description={t("settings.modulesDescription")} />
      <ModulesForm
        key={JSON.stringify(ctx.features) + ctx.org.industry_preset}
        orgId={ctx.org.id}
        preset={ctx.org.industry_preset}
        features={ctx.features}
      />
    </div>
  );
}
