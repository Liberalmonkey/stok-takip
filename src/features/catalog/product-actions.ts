"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { fail, type ActionResult } from "@/lib/action-result";
import type { Json } from "@/types/database";
import { productSchema, type ProductInput } from "./product-schema";

export async function saveProduct(input: ProductInput): Promise<ActionResult<{ id: string }>> {
  const parsed = productSchema.safeParse(input);
  if (!parsed.success) return { ok: false, messageKey: "errors.invalid" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_product", { p: parsed.data as unknown as Json });
  if (error) return fail(error);
  revalidatePath("/[orgSlug]/products", "page");
  revalidatePath("/[orgSlug]/products/[productId]", "page");
  return { ok: true, data: { id: data } };
}

export type VariantHit = {
  variant_id: string;
  product_id: string;
  sku: string;
  product_name: string;
  variant_name: string | null;
  matched_barcode: string | null;
  exact: boolean;
  tracking: "none" | "lot" | "serial";
  track_expiry: boolean;
  uom_code: string;
  stockable: boolean;
  cost_price: number;
  sale_price: number;
  /** Product VAT rate, null when the product has none (caller falls back to the org default). */
  tax_rate: number | null;
};

const lookupSchema = z.object({ orgId: z.uuid(), query: z.string().trim().min(1).max(128) });

/** Barcode / SKU / name lookup used by the scanner and command palette. RLS applies. */
export async function lookupVariants(orgId: string, query: string, limit = 8): Promise<VariantHit[]> {
  const parsed = lookupSchema.safeParse({ orgId, query });
  if (!parsed.success) return [];
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("lookup_variants", {
    p_org_id: parsed.data.orgId,
    p_query: parsed.data.query,
    p_limit: limit,
  });
  if (error) {
    console.error("[lookupVariants]", error.message);
    return [];
  }
  const seen = new Set<string>();
  const hits = (data ?? []).filter((h) => (seen.has(h.variant_id) ? false : (seen.add(h.variant_id), true)));
  if (!hits.length) return [];
  // Enrich with product tracking / unit so stock forms know which inputs a line needs.
  const [{ data: products }, { data: variants }] = await Promise.all([
    supabase
      .from("products")
      .select("id, type, tracking, track_expiry, uom:uoms!products_base_uom_id_fkey(code), tax:tax_rates(rate)")
      .in("id", [...new Set(hits.map((h) => h.product_id))]),
    supabase.from("product_variants").select("id, cost_price, sale_price").in("id", hits.map((h) => h.variant_id)),
  ]);
  const byId = new Map((products ?? []).map((p) => [p.id, p]));
  const priceById = new Map((variants ?? []).map((v) => [v.id, v]));
  return hits.map((h) => {
    const p = byId.get(h.product_id);
    return {
      ...h,
      tracking: p?.tracking ?? "none",
      track_expiry: p?.track_expiry ?? false,
      uom_code: p?.uom?.code ?? "",
      stockable: p ? p.type === "stocked" || p.type === "consumable" : false,
      cost_price: Number(priceById.get(h.variant_id)?.cost_price ?? 0),
      sale_price: Number(priceById.get(h.variant_id)?.sale_price ?? 0),
      tax_rate: p?.tax?.rate == null ? null : Number(p.tax.rate),
    };
  });
}

const mediaSchema = z.object({ orgId: z.uuid(), productId: z.uuid(), path: z.string().min(1).max(300) });

export async function addProductMedia(orgId: string, productId: string, path: string): Promise<ActionResult> {
  const parsed = mediaSchema.safeParse({ orgId, productId, path });
  if (!parsed.success || !path.startsWith(`${orgId}/${productId}/`)) return { ok: false, messageKey: "errors.invalid" };
  const supabase = await createClient();
  const { count } = await supabase.from("product_media").select("id", { count: "exact", head: true }).eq("product_id", productId);
  const { error } = await supabase
    .from("product_media")
    .insert({ org_id: orgId, product_id: productId, storage_path: path, sort: count ?? 0 });
  if (error) return fail(error);
  revalidatePath("/[orgSlug]/products/[productId]", "page");
  return { ok: true };
}

export async function removeProductMedia(mediaId: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(mediaId).success) return { ok: false, messageKey: "errors.invalid" };
  const supabase = await createClient();
  const { data, error } = await supabase.from("product_media").delete().eq("id", mediaId).select("storage_path").single();
  if (error) return fail(error);
  await supabase.storage.from("product-media").remove([data.storage_path]);
  revalidatePath("/[orgSlug]/products/[productId]", "page");
  return { ok: true };
}
