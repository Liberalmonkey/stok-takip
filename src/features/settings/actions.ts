"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { fail, type ActionResult } from "@/lib/action-result";
import { readForm, zBool, zOptUuid, zUuid } from "@/lib/form-data";
import { FEATURE_KEYS } from "@/lib/features";
import { INDUSTRY_PRESETS } from "@/features/orgs/schemas";

const code = (max: number) => z.string().trim().min(1).max(max).transform((s) => s.toUpperCase());

// ---------- Warehouses ----------
const warehouseSchema = z.object({
  org_id: zUuid,
  id: zOptUuid,
  branch_id: zUuid,
  code: code(16),
  name: z.string().trim().min(1).max(120),
  type: z.enum(["main", "store", "transit", "virtual", "third_party"]),
  is_active: zBool,
});

export async function saveWarehouse(fd: FormData): Promise<ActionResult> {
  const parsed = warehouseSchema.safeParse(readForm(fd));
  if (!parsed.success) return { ok: false, messageKey: "errors.invalid" };
  const { id, org_id, ...values } = parsed.data;
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("warehouses").update(values).eq("id", id)
    : await supabase.from("warehouses").insert({ org_id, ...values });
  if (error) return fail(error);
  revalidatePath("/[orgSlug]/settings/warehouses", "layout");
  return { ok: true };
}

// ---------- Locations ----------
const locationSchema = z.object({
  org_id: zUuid,
  id: zOptUuid,
  warehouse_id: zUuid,
  parent_id: zOptUuid,
  code: code(32),
  name: z.string().trim().max(120).nullable().optional(),
  type: z.enum(["zone", "aisle", "rack", "shelf", "bin"]),
  is_pickable: zBool,
});

export async function saveLocation(fd: FormData): Promise<ActionResult> {
  const parsed = locationSchema.safeParse(readForm(fd));
  if (!parsed.success) return { ok: false, messageKey: "errors.invalid" };
  const { id, org_id, ...values } = parsed.data;
  if (id && values.parent_id === id) return { ok: false, messageKey: "errors.invalid" };
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("locations").update(values).eq("id", id)
    : await supabase.from("locations").insert({ org_id, ...values, name: values.name ?? null });
  if (error) return fail(error);
  revalidatePath("/[orgSlug]/settings/warehouses/[warehouseId]", "page");
  return { ok: true };
}

const SETTINGS_TABLES = { warehouses: "warehouses", locations: "locations", custom_field_definitions: "custom_field_definitions" } as const;

export async function setSettingsArchived(
  table: keyof typeof SETTINGS_TABLES,
  id: string,
  archive: boolean,
): Promise<ActionResult> {
  if (!(table in SETTINGS_TABLES) || !zUuid.safeParse(id).success) return { ok: false, messageKey: "errors.invalid" };
  const supabase = await createClient();
  const { error } = await supabase
    .from(table)
    .update({ archived_at: archive ? new Date().toISOString() : null })
    .eq("id", id);
  if (error) return fail(error);
  revalidatePath("/[orgSlug]/settings", "layout");
  return { ok: true };
}

// ---------- Custom field definitions ----------
const customFieldSchema = z.object({
  org_id: zUuid,
  id: zOptUuid,
  entity: z.enum(["product", "variant", "partner", "warehouse"]),
  key: z.string().trim().regex(/^[a-z][a-z0-9_]{0,39}$/),
  label_tr: z.string().trim().min(1).max(80),
  label_en: z.string().trim().max(80).nullable().optional(),
  field_type: z.enum(["text", "number", "date", "bool", "select", "multiselect"]),
  options: z.string().trim().max(2000).nullable().optional(),
  required: zBool,
  sort: z.coerce.number().int().min(0).max(9999).default(0),
});

export async function saveCustomField(fd: FormData): Promise<ActionResult> {
  const parsed = customFieldSchema.safeParse(readForm(fd));
  if (!parsed.success) return { ok: false, messageKey: "errors.invalid" };
  const { id, org_id, label_tr, label_en, options, ...rest } = parsed.data;
  const opts = (options ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if ((rest.field_type === "select" || rest.field_type === "multiselect") && opts.length === 0) {
    return { ok: false, messageKey: "errors.invalid" };
  }
  const values = { ...rest, label: { tr: label_tr, en: label_en || label_tr }, options: opts };
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("custom_field_definitions").update(values).eq("id", id)
    : await supabase.from("custom_field_definitions").insert({ org_id, ...values });
  if (error) return fail(error);
  revalidatePath("/[orgSlug]/settings/custom-fields", "page");
  return { ok: true };
}

// ---------- Organization settings & modules ----------
const featureFlags = z.partialRecord(z.enum(FEATURE_KEYS), z.boolean());
const orgSettingsSchema = z.object({
  orgId: zUuid,
  name: z.string().trim().min(1).max(120).optional(),
  timezone: z.string().min(1).max(64).optional(),
  valuation_method: z.enum(["weighted_average", "fifo"]).optional(),
  allow_negative_stock: z.boolean().optional(),
  industry_preset: z.enum(INDUSTRY_PRESETS).optional(),
  apply_preset: z.boolean().optional(),
  features: featureFlags.optional(),
});

/** Updates org name/timezone/stock policy or module flags via `org_update_settings` (settings.manage). */
export async function updateOrgSettings(input: z.input<typeof orgSettingsSchema>): Promise<ActionResult> {
  const parsed = orgSettingsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, messageKey: "errors.invalid" };
  const { orgId, ...patch } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("org_update_settings", { p_org: orgId, p: patch });
  if (error) {
    if (error.code === "ST003" && error.message.startsWith("Feature in use")) return { ok: false, messageKey: "settings.featureInUse" };
    if (error.code === "ST003" && error.message.startsWith("Valuation")) return { ok: false, messageKey: "settings.valuationLocked" };
    if (error.code === "22023" && error.message === "Invalid timezone") return { ok: false, messageKey: "settings.invalidTimezone" };
    return fail(error);
  }
  revalidatePath("/[orgSlug]", "layout");
  return { ok: true };
}
