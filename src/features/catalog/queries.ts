import "server-only";
import { createClient } from "@/lib/supabase/server";

export type Option = { value: string; label: string };

export type CustomFieldDef = {
  id: string;
  key: string;
  label: Record<string, string>;
  field_type: "text" | "number" | "date" | "bool" | "select" | "multiselect";
  options: string[];
  required: boolean;
};

/** Lookup lists for the product form. */
export async function getProductFormOptions(orgId: string) {
  const supabase = await createClient();
  const [cats, brands, uoms, taxes, fields] = await Promise.all([
    supabase.from("v_categories").select("id, path, sort_path").eq("org_id", orgId).is("archived_at", null),
    supabase.from("brands").select("id, name").eq("org_id", orgId).is("archived_at", null).order("name"),
    supabase.from("uoms").select("id, code, name").eq("org_id", orgId).is("archived_at", null).order("code"),
    supabase.from("tax_rates").select("id, name, is_default").eq("org_id", orgId).is("archived_at", null).order("rate"),
    supabase
      .from("custom_field_definitions")
      .select("id, key, label, field_type, options, required")
      .eq("org_id", orgId)
      .eq("entity", "product")
      .is("archived_at", null)
      .order("sort"),
  ]);
  for (const r of [cats, brands, uoms, taxes, fields]) if (r.error) throw r.error;

  return {
    categories: (cats.data ?? [])
      .sort((a, b) => (a.sort_path ?? []).join("\u0000").localeCompare((b.sort_path ?? []).join("\u0000"), "tr"))
      .map((c) => ({ value: c.id!, label: c.path! })),
    brands: (brands.data ?? []).map((b) => ({ value: b.id, label: b.name })),
    uoms: (uoms.data ?? []).map((u) => ({ value: u.id, label: `${u.code} — ${u.name}` })),
    taxRates: (taxes.data ?? []).map((t) => ({ value: t.id, label: t.name })),
    defaultTaxRateId: taxes.data?.find((t) => t.is_default)?.id ?? null,
    defaultUomId: uoms.data?.find((u) => u.code === "ADET")?.id ?? uoms.data?.[0]?.id ?? null,
    customFields: (fields.data ?? []) as unknown as CustomFieldDef[],
  };
}

export type ProductFormOptions = Awaited<ReturnType<typeof getProductFormOptions>>;
