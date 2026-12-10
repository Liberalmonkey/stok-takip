"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, type ActionResult } from "@/lib/action-result";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database";
import { fulfilSchema, orderSchema, type FulfilInput, type OrderInput, type OrderKind } from "./schemas";

const revalidateCommerce = () => {
  // Orders touch stock, partners and finance pages; refresh the whole org subtree.
  revalidatePath("/[orgSlug]", "layout");
};

export async function saveOrder(input: OrderInput): Promise<ActionResult<{ id: string }>> {
  const parsed = orderSchema.safeParse(input);
  if (!parsed.success) return { ok: false, messageKey: "errors.invalid" };
  const { kind, partner_id, due_date, reference, ...rest } = parsed.data;
  const p =
    kind === "purchase"
      ? { ...rest, supplier_id: partner_id, expected_date: due_date, supplier_ref: reference }
      : { ...rest, customer_id: partner_id, delivery_date: due_date, customer_ref: reference };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(kind === "purchase" ? "po_save" : "so_save", { p: p as unknown as Json });
  if (error) return fail(error);
  revalidateCommerce();
  return { ok: true, data: { id: data } };
}

const ORDER_ACTIONS = {
  purchase: ["order", "cancel", "close"],
  sales: ["confirm", "reserve", "cancel", "close"],
} as const;
export type OrderAction = (typeof ORDER_ACTIONS)[OrderKind][number];

export async function orderAction(kind: OrderKind, id: string, action: OrderAction): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success || !(ORDER_ACTIONS[kind] as readonly string[]).includes(action)) {
    return { ok: false, messageKey: "errors.invalid" };
  }
  const supabase = await createClient();
  const { error } =
    kind === "purchase"
      ? await supabase.rpc("po_set_status", { p_po_id: id, p_action: action })
      : action === "confirm"
        ? await supabase.rpc("so_confirm", { p_so_id: id })
        : action === "reserve"
          ? await supabase.rpc("so_reserve", { p_so_id: id })
          : await supabase.rpc("so_set_status", { p_so_id: id, p_action: action });
  if (error) return fail(error);
  revalidateCommerce();
  return { ok: true };
}

/** Posts a goods receipt (purchase) or shipment (sales). */
export async function fulfilOrder(input: FulfilInput): Promise<ActionResult<{ id: string }>> {
  const parsed = fulfilSchema.safeParse(input);
  if (!parsed.success) return { ok: false, messageKey: "errors.invalid" };
  const { kind, order_id, lines, ...rest } = parsed.data;
  const supabase = await createClient();
  const { data, error } =
    kind === "purchase"
      ? await supabase.rpc("po_receive", {
          p: { ...rest, po_id: order_id, lines: lines.map(({ line_id, ...l }) => ({ ...l, po_line_id: line_id })) } as unknown as Json,
        })
      : await supabase.rpc("so_ship", {
          p: { ...rest, so_id: order_id, lines: lines.map(({ line_id, ...l }) => ({ ...l, so_line_id: line_id })) } as unknown as Json,
        });
  if (error) return fail(error);
  revalidateCommerce();
  return { ok: true, data: { id: data } };
}

export async function invoiceFromOrder(kind: OrderKind, id: string): Promise<ActionResult<{ id: string }>> {
  if (!z.uuid().safeParse(id).success) return { ok: false, messageKey: "errors.invalid" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("invoice_from_order", { p_type: kind, p_order_id: id });
  if (error) return fail(error);
  revalidateCommerce();
  return { ok: true, data: { id: data } };
}
