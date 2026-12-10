import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shell/page-header";
import { UomsView } from "@/features/catalog/components/uoms-view";
import { getOrgContext } from "@/lib/auth/session";
import { ilikePattern, parseListParams } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

export default async function UomsPage({ params, searchParams }: PageProps<"/[orgSlug]/uoms">) {
  const { orgSlug } = await params;
  const ctx = await getOrgContext(orgSlug);
  const lp = parseListParams(await searchParams);
  const supabase = await createClient();

  let query = supabase
    .from("uoms")
    .select("id, code, name, kind, decimals, archived_at")
    .eq("org_id", ctx.org.id)
    .order("kind")
    .order("code");
  query = lp.archived ? query.not("archived_at", "is", null) : query.is("archived_at", null);
  if (lp.q) query = query.or(`code.ilike.${ilikePattern(lp.q)},name.ilike.${ilikePattern(lp.q)}`);
  const { data, error } = await query;
  if (error) throw error;

  const t = await getTranslations("nav");
  return (
    <div className="space-y-4">
      <PageHeader title={t("uoms")} />
      <UomsView orgId={ctx.org.id} rows={data} canWrite={ctx.permissions.includes("catalog.write")} />
    </div>
  );
}
