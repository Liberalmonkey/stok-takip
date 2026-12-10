import "server-only";
import { ilikePattern, pageRange, type ListParams } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";
import type { OrderKind } from "./schemas";

export type OrderListRow = {
  id: string;
  number: string;
  status: string;
  partner_name: string;
  warehouse_code: string;
  order_date: string;
  due_date: string | null;
  currency: string;
  total: number;
};

export async function listOrders(orgId: string, kind: OrderKind, lp: ListParams, status: string | null) {
  const { from, to } = pageRange(lp);
  const supabase = await createClient();
  const sort = lp.sort ?? "order_date";
  const asc = lp.sort ? lp.dir === "asc" : false;
  if (kind === "purchase") {
    let q = supabase
      .from("purchase_orders")
      .select("id, number, status, order_date, expected_date, currency, total, partner:partners!inner(name), warehouse:warehouses(code)", { count: "exact" })
      .eq("org_id", orgId)
      .order(sort, { ascending: asc })
      .order("number", { ascending: false })
      .range(from, to);
    if (status === "open") q = q.in("status", ["ordered", "partial"]);
    else if (status) q = q.eq("status", status as never);
    if (lp.q) {
      const p = ilikePattern(lp.q);
      q = q.or(`number.ilike.${p},supplier_ref.ilike.${p}`);
    }
    const { data, count, error } = await q;
    if (error) throw error;
    return {
      total: count ?? 0,
      rows: data.map((o) => ({
        id: o.id, number: o.number, status: o.status, partner_name: o.partner.name, warehouse_code: o.warehouse?.code ?? "",
        order_date: o.order_date, due_date: o.expected_date, currency: o.currency, total: Number(o.total),
      })) as OrderListRow[],
    };
  }
  let q = supabase
    .from("sales_orders")
    .select("id, number, status, order_date, delivery_date, currency, total, partner:partners!inner(name), warehouse:warehouses(code)", { count: "exact" })
    .eq("org_id", orgId)
    .order(sort, { ascending: asc })
    .order("number", { ascending: false })
    .range(from, to);
  if (status === "open") q = q.in("status", ["confirmed", "partial"]);
  else if (status) q = q.eq("status", status as never);
  if (lp.q) q = q.ilike("number", ilikePattern(lp.q));
  const { data, count, error } = await q;
  if (error) throw error;
  return {
    total: count ?? 0,
    rows: data.map((o) => ({
      id: o.id, number: o.number, status: o.status, partner_name: o.partner.name, warehouse_code: o.warehouse?.code ?? "",
      order_date: o.order_date, due_date: o.delivery_date, currency: o.currency, total: Number(o.total),
    })) as OrderListRow[],
  };
}

export type OrderLine = {
  id: string;
  line_no: number;
  variant_id: string;
  product_name: string;
  variant_name: string | null;
  sku: string;
  uom_code: string;
  tracking: "none" | "lot" | "serial";
  track_expiry: boolean;
  stockable: boolean;
  description: string | null;
  qty: number;
  unit_price: number;
  discount_pct: number;
  tax_rate: number;
  line_net: number;
  line_tax: number;
  done_qty: number; // received (PO) / shipped (SO)
  returned_qty: number;
  invoiced_qty: number;
  reserved_qty: number;
};

export type OrderDetail = {
  id: string;
  kind: OrderKind;
  number: string;
  status: string;
  partner_id: string;
  partner_name: string;
  partner_tax_no: string | null;
  partner_tax_office: string | null;
  partner_address: string | null;
  warehouse_id: string;
  warehouse_label: string;
  currency: string;
  exchange_rate: number;
  order_date: string;
  due_date: string | null;
  reference: string | null;
  notes: string | null;
  subtotal: number;
  tax_total: number;
  total: number;
  lines: OrderLine[];
  docs: { id: string; number: string; posted_at: string; qty: number }[];
  invoices: { id: string; number: string; status: string; total: number }[];
};

const VARIANT_SELECT =
  "variant:product_variants!inner(sku, name, product:products!inner(name, type, tracking, track_expiry, uom:uoms!products_base_uom_id_fkey(code)))";

type RawLine = {
  id: string; line_no: number; variant_id: string; description: string | null; qty: number; unit_price: number;
  discount_pct: number; tax_rate: number; line_net: number | null; line_tax: number | null; returned_qty: number; invoiced_qty: number;
  variant: { sku: string; name: string | null; product: { name: string; type: string; tracking: "none" | "lot" | "serial"; track_expiry: boolean; uom: { code: string } | null } };
};

const mapLine = (l: RawLine, done: number, reserved: number): OrderLine => ({
  id: l.id, line_no: l.line_no, variant_id: l.variant_id, product_name: l.variant.product.name, variant_name: l.variant.name,
  sku: l.variant.sku, uom_code: l.variant.product.uom?.code ?? "", tracking: l.variant.product.tracking,
  track_expiry: l.variant.product.track_expiry,
  stockable: l.variant.product.type === "stocked" || l.variant.product.type === "consumable",
  description: l.description, qty: Number(l.qty), unit_price: Number(l.unit_price), discount_pct: Number(l.discount_pct),
  tax_rate: Number(l.tax_rate), line_net: Number(l.line_net ?? 0), line_tax: Number(l.line_tax ?? 0), done_qty: done,
  returned_qty: Number(l.returned_qty), invoiced_qty: Number(l.invoiced_qty), reserved_qty: reserved,
});

const partnerAddress = (a: unknown) => ((a as { billing?: string } | null)?.billing ?? null);

export async function getOrder(orgId: string, kind: OrderKind, id: string): Promise<OrderDetail | null> {
  const supabase = await createClient();
  if (kind === "purchase") {
    const { data: o } = await supabase
      .from("purchase_orders")
      .select("*, partner:partners!inner(name, tax_no, tax_office, address), warehouse:warehouses(code, name)")
      .eq("org_id", orgId).eq("id", id).maybeSingle();
    if (!o) return null;
    const [{ data: lines }, { data: docs }, { data: invoices }] = await Promise.all([
      supabase.from("purchase_order_lines").select(`*, ${VARIANT_SELECT}`).eq("po_id", id).order("line_no"),
      supabase.from("goods_receipts").select("id, number, posted_at, lines:goods_receipt_lines(qty)").eq("po_id", id).order("posted_at"),
      supabase.from("invoices").select("id, number, status, total").eq("po_id", id).order("created_at"),
    ]);
    return {
      id: o.id, kind, number: o.number, status: o.status, partner_id: o.supplier_id, partner_name: o.partner.name,
      partner_tax_no: o.partner.tax_no, partner_tax_office: o.partner.tax_office, partner_address: partnerAddress(o.partner.address),
      warehouse_id: o.warehouse_id, warehouse_label: o.warehouse ? `${o.warehouse.code} · ${o.warehouse.name}` : "",
      currency: o.currency, exchange_rate: Number(o.exchange_rate), order_date: o.order_date, due_date: o.expected_date,
      reference: o.supplier_ref, notes: o.notes, subtotal: Number(o.subtotal), tax_total: Number(o.tax_total), total: Number(o.total),
      lines: ((lines ?? []) as unknown as (RawLine & { received_qty: number })[]).map((l) => mapLine(l, Number(l.received_qty), 0)),
      docs: (docs ?? []).map((d) => ({ id: d.id, number: d.number, posted_at: d.posted_at, qty: d.lines.reduce((s, x) => s + Number(x.qty), 0) })),
      invoices: (invoices ?? []).map((i) => ({ ...i, total: Number(i.total) })),
    };
  }
  const { data: o } = await supabase
    .from("sales_orders")
    .select("*, partner:partners!inner(name, tax_no, tax_office, address), warehouse:warehouses(code, name)")
    .eq("org_id", orgId).eq("id", id).maybeSingle();
  if (!o) return null;
  const [{ data: lines }, { data: docs }, { data: invoices }] = await Promise.all([
    supabase.from("sales_order_lines").select(`*, ${VARIANT_SELECT}`).eq("so_id", id).order("line_no"),
    supabase.from("shipments").select("id, number, posted_at, lines:shipment_lines(qty)").eq("so_id", id).order("posted_at"),
    supabase.from("invoices").select("id, number, status, total").eq("so_id", id).order("created_at"),
  ]);
  return {
    id: o.id, kind, number: o.number, status: o.status, partner_id: o.customer_id, partner_name: o.partner.name,
    partner_tax_no: o.partner.tax_no, partner_tax_office: o.partner.tax_office, partner_address: partnerAddress(o.partner.address),
    warehouse_id: o.warehouse_id, warehouse_label: o.warehouse ? `${o.warehouse.code} · ${o.warehouse.name}` : "",
    currency: o.currency, exchange_rate: Number(o.exchange_rate), order_date: o.order_date, due_date: o.delivery_date,
    reference: o.customer_ref, notes: o.notes, subtotal: Number(o.subtotal), tax_total: Number(o.tax_total), total: Number(o.total),
    lines: ((lines ?? []) as unknown as (RawLine & { shipped_qty: number; reserved_qty: number })[]).map((l) =>
      mapLine(l, Number(l.shipped_qty), Number(l.reserved_qty)),
    ),
    docs: (docs ?? []).map((d) => ({ id: d.id, number: d.number, posted_at: d.posted_at, qty: d.lines.reduce((s, x) => s + Number(x.qty), 0) })),
    invoices: (invoices ?? []).map((i) => ({ ...i, total: Number(i.total) })),
  };
}

/** Org default VAT rate (falls back to 0). */
export async function getDefaultTaxRate(orgId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("tax_rates").select("rate").eq("org_id", orgId).eq("is_default", true).is("archived_at", null).limit(1).maybeSingle();
  return Number(data?.rate ?? 0);
}
