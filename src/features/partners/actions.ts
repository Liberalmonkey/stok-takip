"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, type ActionResult } from "@/lib/action-result";
import { readForm, zBool, zNum, zOptUuid, zUuid } from "@/lib/form-data";
import { createClient } from "@/lib/supabase/server";

const optText = (max: number) => z.string().max(max).nullable().optional().transform((v) => v ?? null);

const partnerSchema = z
  .object({
    org_id: zUuid,
    id: zOptUuid,
    name: z.string().min(1).max(200),
    code: optText(32),
    kind: z.enum(["company", "person"]).default("company"),
    is_supplier: zBool,
    is_customer: zBool,
    tax_no: optText(20),
    tax_office: optText(100),
    contact_name: optText(120),
    phone: optText(40),
    email: z.email().max(254).nullable().optional().transform((v) => v ?? null),
    address: optText(500),
    currency: z.string().length(3).toUpperCase().nullable().optional().transform((v) => v ?? "TRY"),
    payment_terms_days: zNum(0).pipe(z.number().int().max(365)),
    credit_limit: z
      .union([z.string(), z.null(), z.undefined()])
      .transform((v) => (v == null ? null : Number(v.replace(",", "."))))
      .pipe(z.number().min(0).finite().nullable()),
    notes: optText(2000),
  })
  .refine((v) => v.is_supplier || v.is_customer, { path: ["is_supplier"] });

export async function savePartner(fd: FormData): Promise<ActionResult> {
  const parsed = partnerSchema.safeParse(readForm(fd));
  if (!parsed.success) return { ok: false, messageKey: "errors.invalid" };
  const { id, address, ...values } = parsed.data;
  const row = { ...values, address: address ? { billing: address } : {} };
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("partners").update(row).eq("id", id)
    : await supabase.from("partners").insert(row);
  if (error) return fail(error);
  revalidatePath("/[orgSlug]/suppliers", "page");
  revalidatePath("/[orgSlug]/customers", "page");
  return { ok: true };
}

export async function setPartnerArchived(id: string, archive: boolean): Promise<ActionResult> {
  if (!zUuid.safeParse(id).success) return { ok: false, messageKey: "errors.invalid" };
  const supabase = await createClient();
  const { error } = await supabase
    .from("partners")
    .update({ archived_at: archive ? new Date().toISOString() : null })
    .eq("id", id);
  if (error) return fail(error);
  revalidatePath("/[orgSlug]/suppliers", "page");
  revalidatePath("/[orgSlug]/customers", "page");
  return { ok: true };
}

export type PartnerOption = { id: string; name: string; currency: string; payment_terms_days: number };

/** Active partners for order/invoice pickers. */
export async function listPartnerOptions(orgId: string, role: "supplier" | "customer"): Promise<PartnerOption[]> {
  if (!zUuid.safeParse(orgId).success) return [];
  const supabase = await createClient();
  const { data } = await supabase
    .from("partners")
    .select("id, name, currency, payment_terms_days")
    .eq("org_id", orgId)
    .eq(role === "supplier" ? "is_supplier" : "is_customer", true)
    .is("archived_at", null)
    .order("name")
    .limit(500);
  return data ?? [];
}
