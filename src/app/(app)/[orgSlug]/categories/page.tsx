import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shell/page-header";
import { CategoriesView, type CategoryRow } from "@/features/catalog/components/categories-view";
import { getOrgContext } from "@/lib/auth/session";
import { parseListParams } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

export default async function CategoriesPage({ params, searchParams }: PageProps<"/[orgSlug]/categories">) {
  const { orgSlug } = await params;
  const ctx = await getOrgContext(orgSlug);
  const lp = parseListParams(await searchParams);
  const supabase = await createClient();

  // Trees are small: load all, sort by materialized sort path, filter in memory.
  const { data, error } = await supabase
    .from("v_categories")
    .select("id, name, parent_id, sort, path, depth, archived_at, sort_path")
    .eq("org_id", ctx.org.id);
  if (error) throw error;

  const q = lp.q.toLocaleLowerCase("tr-TR");
  const rows = (data ?? [])
    .filter((r) => (lp.archived ? r.archived_at : !r.archived_at))
    .filter((r) => !q || (r.path ?? "").toLocaleLowerCase("tr-TR").includes(q))
    .sort((a, b) => (a.sort_path ?? []).join("\u0000").localeCompare((b.sort_path ?? []).join("\u0000"), "tr"))
    .map((r) => ({ ...r, path: r.path ?? r.name ?? "", depth: r.depth ?? 0 })) as CategoryRow[];

  const t = await getTranslations("nav");
  return (
    <div className="space-y-4">
      <PageHeader title={t("categories")} />
      <CategoriesView orgId={ctx.org.id} rows={rows} canWrite={ctx.permissions.includes("catalog.write")} />
    </div>
  );
}
