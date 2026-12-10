"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, type ActionResult } from "@/lib/action-result";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database";

const optText = (max: number) => z.string().trim().max(max).optional().transform((v) => v || undefined);
const optDate = z.iso.date().optional().or(z.literal("").transform(() => undefined));
const revalidate = () => revalidatePath("/[orgSlug]", "layout");

const invoiceSchema = z.object({
  id: z.uuid().optional(),
  org_id: z.uuid(),
  type: z.enum(["sales", "purchase"]),
  partner_id: z.uuid(),
  partner_ref: optText(64),
  issue_date: z.iso.date(),
  due_date: optDate,
  currency: z.string().length(3).toUpperCase(),
  exchange_rate: z.coerce.number().positive().finite(),
  notes: optText(2000),
  lines: z
    .array(
      z.object({
        variant_id: z.uuid().optional(),
        description: z.string().trim().min(1).max(500),
        qty: z.coerce.number().positive().finite(),
        unit_price: z.coerce.number().min(0).finite(),
        discount_pct: z.coerce.number().min(0).max(100),
        tax_rate: z.coerce.number().min(0).max(100),
      }),
    )
    .min(1)
    .max(500),
});
export type InvoiceInput = z.input<typeof invoiceSchema>;

export async function saveInvoice(input: InvoiceInput): Promise<ActionResult<{ id: string }>> {
  const parsed = invoiceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, messageKey: "errors.invalid" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("invoice_save", { p: parsed.data as unknown as Json });
  if (error) return fail(error);
  revalidate();
  return { ok: true, data: { id: data } };
}

export async function invoiceAction(id: string, action: "issue" | "void" | "delete"): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success || !["issue", "void", "delete"].includes(action)) {
    return { ok: false, messageKey: "errors.invalid" };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("invoice_set_status", { p_invoice_id: id, p_action: action });
  if (error) return fail(error);
  revalidate();
  return { ok: true };
}

const paymentSchema = z.object({
  invoice_id: z.uuid(),
  amount: z.coerce.number().positive().finite(),
  method: z.enum(["cash", "bank", "card", "other"]),
  paid_at: z.iso.date(),
  reference: optText(100),
  note: optText(500),
  idempotency_key: z.string().min(8).max(64),
});
export type PaymentInput = z.input<typeof paymentSchema>;

export async function recordPayment(input: PaymentInput): Promise<ActionResult> {
  const parsed = paymentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, messageKey: "errors.invalid" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("payment_record", { p: parsed.data as unknown as Json });
  if (error) return fail(error);
  revalidate();
  return { ok: true };
}
