"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { fail, type ActionResult } from "@/lib/action-result";
import { readForm, zOptUuid, zUuid } from "@/lib/form-data";

const revalidate = (path: string) => revalidatePath(`/[orgSlug]/${path}`, "page");

// ---------- Brands ----------
const brandSchema = z.object({ org_id: zUuid, id: zOptUuid, name: z.string().min(1).max(120) });

export async function saveBrand(fd: FormData): Promise<ActionResult> {
  const parsed = brandSchema.safeParse(readForm(fd));
  if (!parsed.success) return { ok: false, messageKey: "errors.invalid" };
  const { id, ...values } = parsed.data;
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("brands").update({ name: values.name }).eq("id", id)
    : await supabase.from("brands").insert(values);
  if (error) return fail(error);
  revalidate("brands");
  return { ok: true };
}

// ---------- Categories ----------
const categorySchema = z.object({
  org_id: zUuid,
  id: zOptUuid,
  name: z.string().min(1).max(120),
  parent_id: zOptUuid,
  sort: z.coerce.number().int().min(0).max(9999).default(0),
});

export async function saveCategory(fd: FormData): Promise<ActionResult> {
  const parsed = categorySchema.safeParse(readForm(fd));
  if (!parsed.success) return { ok: false, messageKey: "errors.invalid" };
  const { id, org_id, ...values } = parsed.data;
  if (id && values.parent_id === id) return { ok: false, messageKey: "errors.invalid" };
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("categories").update(values).eq("id", id)
    : await supabase.from("categories").insert({ org_id, ...values });
  if (error) return fail(error);
  revalidate("categories");
  return { ok: true };
}

// ---------- Units of measure ----------
const uomSchema = z.object({
  org_id: zUuid,
  id: zOptUuid,
  code: z.string().min(1).max(16).transform((s) => s.toUpperCase()),
  name: z.string().min(1).max(60),
  kind: z.enum(["count", "weight", "volume", "length", "area", "time"]),
  decimals: z.coerce.number().int().min(0).max(4),
});

export async function saveUom(fd: FormData): Promise<ActionResult> {
  const parsed = uomSchema.safeParse(readForm(fd));
  if (!parsed.success) return { ok: false, messageKey: "errors.invalid" };
  const { id, org_id, ...values } = parsed.data;
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("uoms").update(values).eq("id", id)
    : await supabase.from("uoms").insert({ org_id, ...values });
  if (error) return fail(error);
  revalidate("uoms");
  return { ok: true };
}

// ---------- Archive / restore ----------
const ARCHIVABLE = { brands: "brands", categories: "categories", uoms: "uoms", products: "products" } as const;
type Archivable = keyof typeof ARCHIVABLE;

export async function setArchived(table: Archivable, id: string, archive: boolean): Promise<ActionResult> {
  if (!(table in ARCHIVABLE) || !zUuid.safeParse(id).success) return { ok: false, messageKey: "errors.invalid" };
  const supabase = await createClient();
  const { error } = await supabase
    .from(table)
    .update({ archived_at: archive ? new Date().toISOString() : null })
    .eq("id", id);
  if (error) return fail(error);
  revalidate(table);
  return { ok: true };
}
