"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, type ActionResult } from "@/lib/action-result";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database";
import { countCreateSchema, stockDocumentSchema, transferSchema, type StockDocumentInput, type TransferInput } from "./schemas";

const revalidateStock = () => revalidatePath("/[orgSlug]/stock", "layout");
const uuid = z.uuid();

export async function postStockDocument(input: StockDocumentInput): Promise<ActionResult<{ id: string }>> {
  const parsed = stockDocumentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, messageKey: "errors.invalid" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("stock_post_document", { p: parsed.data as unknown as Json });
  if (error) return fail(error);
  revalidateStock();
  return { ok: true, data: { id: data } };
}

export async function reverseMovement(movementId: string, reason: string): Promise<ActionResult> {
  if (!uuid.safeParse(movementId).success) return { ok: false, messageKey: "errors.invalid" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("stock_reverse_movement", {
    p_movement_id: movementId,
    p_reason: reason.trim().slice(0, 200) || undefined,
  });
  if (error) return fail(error);
  revalidateStock();
  return { ok: true };
}

export async function createTransfer(input: TransferInput): Promise<ActionResult<{ id: string }>> {
  const parsed = transferSchema.safeParse(input);
  if (!parsed.success) return { ok: false, messageKey: "errors.invalid" };
  const { dispatch, ...payload } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("stock_transfer_create", { p: payload as unknown as Json });
  if (error) return fail(error);
  if (dispatch) {
    const res = await supabase.rpc("stock_transfer_dispatch", { p_transfer_id: data });
    if (res.error) {
      // The transfer stays as a draft; the user can fix stock and dispatch it later.
      revalidateStock();
      return fail(res.error);
    }
  }
  revalidateStock();
  return { ok: true, data: { id: data } };
}

const TRANSFER_OPS = {
  dispatch: "stock_transfer_dispatch",
  receive: "stock_transfer_receive",
  cancel: "stock_transfer_cancel",
} as const;

export async function transferAction(id: string, op: keyof typeof TRANSFER_OPS): Promise<ActionResult> {
  if (!uuid.safeParse(id).success || !(op in TRANSFER_OPS)) return { ok: false, messageKey: "errors.invalid" };
  const supabase = await createClient();
  const { error } = await supabase.rpc(TRANSFER_OPS[op], { p_transfer_id: id });
  if (error) return fail(error);
  revalidateStock();
  return { ok: true };
}

export async function createCount(input: z.input<typeof countCreateSchema>): Promise<ActionResult<{ id: string }>> {
  const parsed = countCreateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, messageKey: "errors.invalid" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("stock_count_create", { p: parsed.data as unknown as Json });
  if (error) return fail(error);
  revalidateStock();
  return { ok: true, data: { id: data } };
}

export async function setCountedQty(lineId: string, counted: number | null): Promise<ActionResult> {
  if (!uuid.safeParse(lineId).success || (counted !== null && !(Number.isFinite(counted) && counted >= 0))) {
    return { ok: false, messageKey: "errors.invalid" };
  }
  const supabase = await createClient();
  const { error } = await supabase.from("stock_count_lines").update({ counted_qty: counted }).eq("id", lineId);
  if (error) return fail(error);
  return { ok: true };
}

const addLineSchema = z.object({
  variant_id: z.uuid(),
  location_id: z.uuid(),
  counted_qty: z.number().min(0).optional(),
  lot_no: z.string().trim().max(64).optional(),
});

export async function addCountLine(countId: string, line: z.input<typeof addLineSchema>): Promise<ActionResult> {
  const parsed = addLineSchema.safeParse(line);
  if (!uuid.safeParse(countId).success || !parsed.success) return { ok: false, messageKey: "errors.invalid" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("stock_count_add_line", { p_count_id: countId, p_line: parsed.data as unknown as Json });
  if (error) return fail(error);
  revalidatePath("/[orgSlug]/stock/counts/[countId]", "page");
  return { ok: true };
}

const COUNT_OPS = { post: "stock_count_post", cancel: "stock_count_cancel" } as const;

export async function countAction(id: string, op: keyof typeof COUNT_OPS): Promise<ActionResult> {
  if (!uuid.safeParse(id).success || !(op in COUNT_OPS)) return { ok: false, messageKey: "errors.invalid" };
  const supabase = await createClient();
  const { error } = await supabase.rpc(COUNT_OPS[op], { p_count_id: id });
  if (error) return fail(error);
  revalidateStock();
  return { ok: true };
}

export type LotStock = { lot_id: string; lot_no: string; expiry_date: string | null; on_hand: number };

/** Lots with stock at a location, FEFO order (earliest expiry first). */
export async function listLotStock(variantId: string, locationId: string): Promise<LotStock[]> {
  if (!uuid.safeParse(variantId).success || !uuid.safeParse(locationId).success) return [];
  const supabase = await createClient();
  const { data } = await supabase
    .from("v_stock_on_hand")
    .select("lot_id, lot_no, expiry_date, on_hand")
    .eq("variant_id", variantId)
    .eq("location_id", locationId)
    .not("lot_id", "is", null)
    .gt("on_hand", 0)
    .order("expiry_date", { ascending: true, nullsFirst: false });
  return (data ?? []).map((r) => ({
    lot_id: r.lot_id!, lot_no: r.lot_no!, expiry_date: r.expiry_date, on_hand: Number(r.on_hand),
  }));
}
