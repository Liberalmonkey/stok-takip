import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shell/page-header";
import { ProductsView, type ProductListRow } from "@/features/catalog/components/products-view";
import { getOrgContext } from "@/lib/auth/session";
import { ilikePattern, pageRange, parseListParams } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

const SORTS = ["name", "created_at", "updated_at"] as const;

export default async function ProductsPage({ params, searchParams }: PageProps<"/[orgSlug]/products">) {
  const { orgSlug } = await params;
  const ctx = await getOrgContext(orgSlug);
  const lp = parseListParams(await searchParams, SORTS);
  const { from, to } = pageRange(lp);
  const supabase = await createClient();

  // SKU / barcode search resolves product ids first (exact + partial via RPC).
  let idFilter: string[] | null = null;
  if (lp.q) {
    const { data: hits } = await supabase.rpc("lookup_variants", { p_org_id: ctx.org.id, p_query: lp.q, p_limit: 50 });
    idFilter = [...new Set((hits ?? []).map((h) => h.product_id))];
  }

  let query = supabase
    .from("products")
    .select(
      `id, name, type, is_active, archived_at,
       category:categories(name), brand:brands(name), uom:uoms!products_base_uom_id_fkey(code),
       product_variants(id, sku, sale_price, is_default, archived_at, product_barcodes(barcode, is_primary)),
       product_media(storage_path, sort)`,
      { count: "exact" },
    )
    .eq("org_id", ctx.org.id)
    .order(lp.sort ?? "name", { ascending: lp.sort ? lp.dir === "asc" : true })
    .range(from, to);
  query = lp.archived ? query.not("archived_at", "is", null) : query.is("archived_at", null);
  if (lp.q) query = query.or(`name.ilike.${ilikePattern(lp.q)}${idFilter?.length ? `,id.in.(${idFilter.join(",")})` : ""}`);
  const { data, count, error } = await query;
  if (error) throw error;

  const thumbPaths = data
    .map((p) => [...p.product_media].sort((a, b) => a.sort - b.sort)[0]?.storage_path)
    .filter((p): p is string => !!p);
  const signed = thumbPaths.length
    ? (await supabase.storage.from("product-media").createSignedUrls(thumbPaths, 3600)).data ?? []
    : [];
  const urlByPath = new Map(signed.map((s) => [s.path, s.signedUrl]));

  const rows: ProductListRow[] = data.map((p) => {
    const live = p.product_variants.filter((v) => !v.archived_at);
    const def = live.find((v) => v.is_default) ?? live[0];
    const thumb = [...p.product_media].sort((a, b) => a.sort - b.sort)[0]?.storage_path;
    return {
      id: p.id,
      name: p.name,
      type: p.type,
      is_active: p.is_active,
      archived_at: p.archived_at,
      category: p.category?.name ?? null,
      brand: p.brand?.name ?? null,
      uom: p.uom?.code ?? null,
      sku: def?.sku ?? null,
      barcode: def?.product_barcodes.find((b) => b.is_primary)?.barcode ?? def?.product_barcodes[0]?.barcode ?? null,
      sale_price: def ? Number(def.sale_price) : null,
      variant_count: live.length,
      thumb: thumb ? (urlByPath.get(thumb) ?? null) : null,
    };
  });

  const t = await getTranslations("nav");
  return (
    <div className="space-y-4">
      <PageHeader title={t("products")} />
      <ProductsView
        orgSlug={orgSlug}
        rows={rows}
        total={count ?? 0}
        page={lp.page}
        size={lp.size}
        canWrite={ctx.permissions.includes("catalog.write")}
        currency={ctx.org.base_currency}
        showVariants={ctx.features.variants}
      />
    </div>
  );
}
