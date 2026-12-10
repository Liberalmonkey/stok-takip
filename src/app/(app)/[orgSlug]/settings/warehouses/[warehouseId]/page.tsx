import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shell/page-header";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { LocationsView, type LocationRow } from "@/features/settings/components/locations-view";
import { requirePermission } from "@/lib/auth/require";
import { parseListParams } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

export default async function WarehouseDetailPage({ params, searchParams }: PageProps<"/[orgSlug]/settings/warehouses/[warehouseId]">) {
  const { orgSlug, warehouseId } = await params;
  const ctx = await requirePermission(orgSlug, "settings.manage");
  const lp = parseListParams(await searchParams);
  const supabase = await createClient();

  const [{ data: wh }, { data: locs, error }] = await Promise.all([
    supabase.from("warehouses").select("id, code, name").eq("org_id", ctx.org.id).eq("id", warehouseId).maybeSingle(),
    supabase
      .from("v_locations")
      .select("id, parent_id, code, name, type, is_pickable, is_default, archived_at, path, depth")
      .eq("warehouse_id", warehouseId),
  ]);
  if (error) throw error;
  if (!wh) notFound();

  const q = lp.q.toLocaleUpperCase("tr-TR");
  const rows = (locs ?? [])
    .filter((l) => !q || (l.path ?? "").includes(q) || (l.name ?? "").toLocaleUpperCase("tr-TR").includes(q))
    .sort((a, b) => (a.path ?? "").localeCompare(b.path ?? "", "tr")) as LocationRow[];

  const t = await getTranslations("settings");
  return (
    <div className="space-y-4">
      <PageHeader title={`${wh.code} — ${wh.name}`} description={t("locations")} />
      <TableToolbar />
      <LocationsView orgId={ctx.org.id} warehouseId={wh.id} rows={rows} showArchived={lp.archived} />
    </div>
  );
}
