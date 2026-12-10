import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shell/page-header";
import { CustomFieldsView, type CustomFieldRow } from "@/features/settings/components/custom-fields-view";
import { requirePermission } from "@/lib/auth/require";
import { parseListParams } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

export default async function CustomFieldsPage({ params, searchParams }: PageProps<"/[orgSlug]/settings/custom-fields">) {
  const { orgSlug } = await params;
  const ctx = await requirePermission(orgSlug, "settings.manage");
  const lp = parseListParams(await searchParams);
  const supabase = await createClient();

  let query = supabase
    .from("custom_field_definitions")
    .select("id, entity, key, label, field_type, options, required, sort, archived_at")
    .eq("org_id", ctx.org.id)
    .order("entity")
    .order("sort");
  query = lp.archived ? query.not("archived_at", "is", null) : query.is("archived_at", null);
  const { data, error } = await query;
  if (error) throw error;

  const q = lp.q.toLocaleLowerCase("tr-TR");
  const rows = (data as unknown as CustomFieldRow[]).filter(
    (r) => !q || r.key.includes(q) || (r.label.tr ?? "").toLocaleLowerCase("tr-TR").includes(q),
  );

  const t = await getTranslations("nav");
  return (
    <div className="space-y-4">
      <PageHeader title={t("customFields")} />
      <CustomFieldsView orgId={ctx.org.id} rows={rows} />
    </div>
  );
}
