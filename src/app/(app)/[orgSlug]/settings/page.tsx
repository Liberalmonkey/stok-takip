import { getTranslations } from "next-intl/server";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/shell/page-header";
import { requirePermission } from "@/lib/auth/require";
import { createClient } from "@/lib/supabase/server";
import { OrgSettingsForm } from "@/features/settings/components/org-settings-form";

export default async function OrganizationSettingsPage({ params }: PageProps<"/[orgSlug]/settings">) {
  const { orgSlug } = await params;
  const ctx = await requirePermission(orgSlug, "settings.manage");
  const t = await getTranslations();
  const supabase = await createClient();
  const { count, error } = await supabase.from("stock_movements").select("id", { count: "exact", head: true }).eq("org_id", ctx.org.id);
  if (error) throw error;
  const s = (ctx.org.settings ?? {}) as { valuation_method?: string; allow_negative_stock?: boolean };

  return (
    <div className="space-y-4">
      <PageHeader title={t("nav.organization")} description={t("settings.orgDescription")} />
      <Card>
        <CardContent>
          <OrgSettingsForm
            key={`${ctx.org.name}|${ctx.org.timezone}|${s.valuation_method}|${s.allow_negative_stock}`}
            orgId={ctx.org.id}
            name={ctx.org.name}
            timezone={ctx.org.timezone}
            valuation={s.valuation_method === "fifo" ? "fifo" : "weighted_average"}
            allowNegative={s.allow_negative_stock === true}
            valuationLocked={(count ?? 0) > 0}
            canEdit
          />
        </CardContent>
      </Card>
    </div>
  );
}
