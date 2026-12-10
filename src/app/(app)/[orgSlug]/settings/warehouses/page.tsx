import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shell/page-header";
import { WarehousesView, type WarehouseRow } from "@/features/settings/components/warehouses-view";
import { requirePermission } from "@/lib/auth/require";
import { ilikePattern, parseListParams } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

export default async function WarehousesPage({ params, searchParams }: PageProps<"/[orgSlug]/settings/warehouses">) {
  const { orgSlug } = await params;
  const ctx = await requirePermission(orgSlug, "settings.manage");
  const lp = parseListParams(await searchParams);
  const supabase = await createClient();

  let query = supabase
    .from("warehouses")
    .select("id, code, name, type, is_active, archived_at, branch_id, branch:branches(name), locations(count)")
    .eq("org_id", ctx.org.id)
    .order("code");
  query = lp.archived ? query.not("archived_at", "is", null) : query.is("archived_at", null);
  if (lp.q) query = query.or(`code.ilike.${ilikePattern(lp.q)},name.ilike.${ilikePattern(lp.q)}`);
  const [{ data, error }, { data: branches }] = await Promise.all([
    query,
    supabase.from("branches").select("id, code, name").eq("org_id", ctx.org.id).order("code"),
  ]);
  if (error) throw error;

  const rows: WarehouseRow[] = data.map((w) => ({
    id: w.id, code: w.code, name: w.name, type: w.type, is_active: w.is_active, archived_at: w.archived_at,
    branch_id: w.branch_id, branch: w.branch?.name ?? null, locations: w.locations[0]?.count ?? 0,
  }));

  const t = await getTranslations("nav");
  return (
    <div className="space-y-4">
      <PageHeader title={t("warehouses")} />
      <WarehousesView
        orgSlug={orgSlug}
        orgId={ctx.org.id}
        rows={rows}
        branches={(branches ?? []).map((b) => ({ value: b.id, label: `${b.code} — ${b.name}` }))}
      />
    </div>
  );
}
