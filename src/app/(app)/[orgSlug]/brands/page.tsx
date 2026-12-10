import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shell/page-header";
import { BrandsView } from "@/features/catalog/components/brands-view";
import { getOrgContext } from "@/lib/auth/session";
import { ilikePattern, pageRange, parseListParams } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

export default async function BrandsPage({ params, searchParams }: PageProps<"/[orgSlug]/brands">) {
  const { orgSlug } = await params;
  const ctx = await getOrgContext(orgSlug);
  const lp = parseListParams(await searchParams, ["name"]);
  const { from, to } = pageRange(lp);
  const supabase = await createClient();

  let query = supabase
    .from("brands")
    .select("id, name, archived_at, products(count)", { count: "exact" })
    .eq("org_id", ctx.org.id)
    .order(lp.sort ?? "name", { ascending: lp.dir === "asc" })
    .range(from, to);
  query = lp.archived ? query.not("archived_at", "is", null) : query.is("archived_at", null);
  if (lp.q) query = query.ilike("name", ilikePattern(lp.q));
  const { data, count, error } = await query;
  if (error) throw error;

  const t = await getTranslations("nav");
  return (
    <div className="space-y-4">
      <PageHeader title={t("brands")} />
      <BrandsView
        orgId={ctx.org.id}
        rows={data}
        total={count ?? 0}
        page={lp.page}
        size={lp.size}
        canWrite={ctx.permissions.includes("catalog.write")}
      />
    </div>
  );
}
