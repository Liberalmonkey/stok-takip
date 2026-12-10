import "server-only";
import type { Permission } from "@/lib/auth/permissions";
import { addDays, zonedDayStart } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { ExportKind, Row } from "./datasets";

export type DatasetOptions = { from: string; to: string; days: number; timeZone: string; limit?: number };

/** Permission needed to read each dataset (partners: either side is enough). */
export const DATASET_PERMS: Record<ExportKind, Permission[]> = {
  stock: ["stock.read"],
  movements: ["stock.read"],
  valuation: ["reports.read"],
  turnover: ["reports.read"],
  dead_stock: ["reports.read"],
  margin: ["reports.read"],
  products: ["catalog.read"],
  partners: ["purchasing.read", "sales.read"],
};

const MAX_ROWS = 50_000;
const PAGE = 1000;

type Sb = Awaited<ReturnType<typeof createClient>>;

/** PostgREST caps responses at 1000 rows; page through `build(from, to)`. */
async function fetchAll<T>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>, limit: number) {
  const rows: T[] = [];
  for (let from = 0; from < limit; from += PAGE) {
    const { data, error } = await build(from, Math.min(from + PAGE, limit) - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }
  return rows;
}

async function rpcRows(sb: Sb, fn: "report_valuation" | "report_turnover" | "report_dead_stock" | "report_margin", args: Record<string, unknown>) {
  // Set-returning RPCs accept range headers too.
  return fetchAll((from, to) => sb.rpc(fn as never, args as never).range(from, to) as unknown as PromiseLike<{ data: Row[] | null; error: unknown }>, MAX_ROWS);
}

export async function fetchDataset(kind: ExportKind, orgId: string, opts: DatasetOptions): Promise<Row[]> {
  const sb = await createClient();
  const limit = Math.min(opts.limit ?? MAX_ROWS, MAX_ROWS);

  switch (kind) {
    case "stock":
      return fetchAll((f, t) => sb.from("v_stock_by_variant").select("*").eq("org_id", orgId).neq("on_hand", 0)
        .order("product_name").order("sku").range(f, t), limit) as Promise<Row[]>;

    case "movements":
      return fetchAll((f, t) => sb.from("v_stock_movements").select("*").eq("org_id", orgId)
        .gte("performed_at", zonedDayStart(opts.from, opts.timeZone))
        .lt("performed_at", zonedDayStart(addDays(opts.to, 1), opts.timeZone))
        .order("performed_at", { ascending: false }).range(f, t), limit) as Promise<Row[]>;

    case "valuation":
      return rpcRows(sb, "report_valuation", { p_org: orgId });
    case "turnover":
      return rpcRows(sb, "report_turnover", { p_org: orgId, p_from: opts.from, p_to: opts.to });
    case "dead_stock":
      return rpcRows(sb, "report_dead_stock", { p_org: orgId, p_days: opts.days });
    case "margin":
      return rpcRows(sb, "report_margin", { p_org: orgId, p_from: opts.from, p_to: opts.to });

    case "products": {
      const [variants, cats] = await Promise.all([
        fetchAll((f, t) => sb.from("product_variants")
          .select("sku, name, cost_price, sale_price, reorder_point, reorder_qty, product:products!inner(name, description, type, tracking, track_expiry, category_id, brand:brands(name), uom:uoms(code), tax:tax_rates(rate)), barcodes:product_barcodes(barcode, is_primary)")
          .eq("org_id", orgId).is("archived_at", null).is("product.archived_at", null)
          .order("sku").range(f, t), limit),
        sb.from("v_categories").select("id, path").eq("org_id", orgId),
      ]);
      const path = new Map((cats.data ?? []).map((c) => [c.id, (c.path ?? "").replaceAll(" › ", " > ")]));
      return variants.map((v) => {
        const barcode = [...v.barcodes].sort((a, b) => Number(b.is_primary) - Number(a.is_primary))[0]?.barcode ?? null;
        return {
          sku: v.sku,
          name: v.name ? `${v.product.name} ${v.name}` : v.product.name,
          category: v.product.category_id ? (path.get(v.product.category_id) ?? null) : null,
          brand: v.product.brand?.name ?? null,
          uom: v.product.uom?.code ?? null,
          barcode,
          cost_price: v.cost_price, sale_price: v.sale_price,
          tax_rate: v.product.tax?.rate ?? null,
          reorder_point: v.reorder_point, reorder_qty: v.reorder_qty,
          type: v.product.type, tracking: v.product.tracking, track_expiry: v.product.track_expiry,
          description: v.product.description,
        };
      });
    }

    case "partners": {
      const rows = await fetchAll((f, t) => sb.from("partners")
        .select("code, name, kind, is_supplier, is_customer, tax_no, tax_office, email, phone, contact_name, address, currency, payment_terms_days, credit_limit, notes")
        .eq("org_id", orgId).is("archived_at", null).order("name").range(f, t), limit);
      return rows.map(({ address, ...p }) => ({
        ...p,
        address: address && typeof address === "object" && !Array.isArray(address) && typeof address.billing === "string" ? address.billing : null,
      }));
    }
  }
}
