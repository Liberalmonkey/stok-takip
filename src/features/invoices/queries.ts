import "server-only";
import { createClient } from "@/lib/supabase/server";

export type InvoiceDetail = NonNullable<Awaited<ReturnType<typeof getInvoice>>>;

export async function getInvoice(orgId: string, id: string) {
  const supabase = await createClient();
  const { data: inv } = await supabase
    .from("invoices")
    .select("*, partner:partners!inner(name, tax_no, tax_office, address), so:sales_orders(id, number), po:purchase_orders(id, number)")
    .eq("org_id", orgId).eq("id", id).maybeSingle();
  if (!inv) return null;
  const [{ data: lines }, { data: payments }] = await Promise.all([
    supabase.from("invoice_lines").select("id, line_no, variant_id, description, qty, unit_price, discount_pct, tax_rate, line_net, line_tax, variant:product_variants(sku)").eq("invoice_id", id).order("line_no"),
    supabase.from("payments").select("id, number, amount, method, paid_at, reference, note").eq("invoice_id", id).order("created_at"),
  ]);
  return {
    ...inv,
    partner_address: (inv.partner.address as { billing?: string } | null)?.billing ?? null,
    total: Number(inv.total),
    paid_total: Number(inv.paid_total),
    subtotal: Number(inv.subtotal),
    tax_total: Number(inv.tax_total),
    exchange_rate: Number(inv.exchange_rate),
    lines: (lines ?? []).map((l) => ({
      ...l, sku: l.variant?.sku ?? null, qty: Number(l.qty), unit_price: Number(l.unit_price), discount_pct: Number(l.discount_pct),
      tax_rate: Number(l.tax_rate), line_net: Number(l.line_net ?? 0), line_tax: Number(l.line_tax ?? 0),
    })),
    payments: (payments ?? []).map((p) => ({ ...p, amount: Number(p.amount) })),
  };
}
