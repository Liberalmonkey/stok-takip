import "server-only";
import { createClient } from "@/lib/supabase/server";

export type WarehouseOption = { id: string; code: string; name: string; locations: { id: string; path: string; is_default: boolean }[] };

/** Active warehouses visible to the user (branch-scoped by RLS) with their locations. */
export async function getWarehouseOptions(orgId: string): Promise<WarehouseOption[]> {
  const supabase = await createClient();
  const [{ data: whs, error }, { data: locs, error: e2 }] = await Promise.all([
    supabase.from("warehouses").select("id, code, name").eq("org_id", orgId).eq("is_active", true).is("archived_at", null).order("code"),
    supabase.from("v_locations").select("id, warehouse_id, path, is_default, archived_at").eq("org_id", orgId),
  ]);
  if (error) throw error;
  if (e2) throw e2;
  return (whs ?? []).map((w) => ({
    ...w,
    locations: (locs ?? [])
      .filter((l) => l.warehouse_id === w.id && !l.archived_at)
      .sort((a, b) => Number(b.is_default) - Number(a.is_default) || (a.path ?? "").localeCompare(b.path ?? "", "tr"))
      .map((l) => ({ id: l.id!, path: l.path!, is_default: !!l.is_default })),
  }));
}
