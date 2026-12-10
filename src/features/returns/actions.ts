"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, type ActionResult } from "@/lib/action-result";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database";

const optText = (max: number) => z.string().trim().max(max).optional().transform((v) => v || undefined);

const returnSchema = z.object({
  org_id: z.uuid(),
  direction: z.enum(["customer", "supplier"]),
  partner_id: z.uuid(),
  warehouse_id: z.uuid(),
  order_id: z.uuid().optional(),
  reason: optText(500),
  idempotency_key: z.string().min(8).max(64),
  lines: z
    .array(
      z.object({
        variant_id: z.uuid(),
        location_id: z.uuid(),
        qty: z.coerce.number().positive().finite(),
        disposition: z.enum(["restock", "scrap"]).default("restock"),
        order_line_id: z.uuid().optional(),
        lot_id: z.uuid().optional(),
        lot_no: optText(64),
        expiry_date: z.iso.date().optional().or(z.literal("").transform(() => undefined)),
        serial_nos: z.array(z.string().trim().min(1).max(128)).max(1000).optional(),
      }),
    )
    .min(1)
    .max(500),
});
export type ReturnInput = z.input<typeof returnSchema>;

export async function postReturn(input: ReturnInput): Promise<ActionResult<{ id: string }>> {
  const parsed = returnSchema.safeParse(input);
  if (!parsed.success) return { ok: false, messageKey: "errors.invalid" };
  const { order_id, lines, ...rest } = parsed.data;
  const isCustomer = rest.direction === "customer";
  const p = {
    ...rest,
    so_id: isCustomer ? order_id : undefined,
    po_id: isCustomer ? undefined : order_id,
    lines: lines.map(({ order_line_id, ...l }) => ({
      ...l,
      so_line_id: isCustomer ? order_line_id : undefined,
      po_line_id: isCustomer ? undefined : order_line_id,
    })),
  };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("return_post", { p: p as unknown as Json });
  if (error) return fail(error);
  revalidatePath("/[orgSlug]", "layout");
  return { ok: true, data: { id: data } };
}

export type ReturnableOrder = { id: string; number: string; warehouse_id: string };
export type ReturnableLine = {
  order_line_id: string;
  variant_id: string;
  label: string;
  sku: string;
  tracking: "none" | "lot" | "serial";
  track_expiry: boolean;
  stockable: boolean;
  returnable: number;
};

/** Orders of a partner that still have delivered quantities to return. */
export async function listReturnableOrders(direction: "customer" | "supplier", partnerId: string): Promise<ReturnableOrder[]> {
  if (!z.uuid().safeParse(partnerId).success) return [];
  const supabase = await createClient();
  const { data } =
    direction === "customer"
      ? await supabase.from("sales_orders").select("id, number, warehouse_id").eq("customer_id", partnerId)
          .in("status", ["partial", "shipped", "closed"]).order("order_date", { ascending: false }).limit(100)
      : await supabase.from("purchase_orders").select("id, number, warehouse_id").eq("supplier_id", partnerId)
          .in("status", ["partial", "received", "closed"]).order("order_date", { ascending: false }).limit(100);
  return data ?? [];
}

const LINE_VARIANT = "variant:product_variants!inner(sku, name, product:products!inner(name, type, tracking, track_expiry))";

export async function listReturnableLines(direction: "customer" | "supplier", orderId: string): Promise<ReturnableLine[]> {
  if (!z.uuid().safeParse(orderId).success) return [];
  const supabase = await createClient();
  type Raw = {
    id: string; variant_id: string; returned_qty: number; done: number;
    variant: { sku: string; name: string | null; product: { name: string; type: string; tracking: "none" | "lot" | "serial"; track_expiry: boolean } };
  };
  let rows: Raw[];
  if (direction === "customer") {
    const { data } = await supabase.from("sales_order_lines").select(`id, variant_id, returned_qty, shipped_qty, ${LINE_VARIANT}`).eq("so_id", orderId).order("line_no");
    rows = (data ?? []).map((l) => ({ ...l, done: Number(l.shipped_qty) })) as unknown as Raw[];
  } else {
    const { data } = await supabase.from("purchase_order_lines").select(`id, variant_id, returned_qty, received_qty, ${LINE_VARIANT}`).eq("po_id", orderId).order("line_no");
    rows = (data ?? []).map((l) => ({ ...l, done: Number(l.received_qty) })) as unknown as Raw[];
  }
  return rows
    .map((l) => ({
      order_line_id: l.id,
      variant_id: l.variant_id,
      label: `${l.variant.product.name}${l.variant.name ? ` · ${l.variant.name}` : ""}`,
      sku: l.variant.sku,
      tracking: l.variant.product.tracking,
      track_expiry: l.variant.product.track_expiry,
      stockable: l.variant.product.type === "stocked" || l.variant.product.type === "consumable",
      returnable: l.done - Number(l.returned_qty),
    }))
    .filter((l) => l.returnable > 0);
}
