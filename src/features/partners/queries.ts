import "server-only";
import { ilikePattern, pageRange, type ListParams } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";
import type { PartnerRow } from "./components/partners-view";

/** Paged partner list for one role, with open balance (receivable for customers, payable for suppliers). */
export async function listPartners(orgId: string, role: "supplier" | "customer", lp: ListParams) {
  const { from, to } = pageRange(lp);
  const supabase = await createClient();
  let query = supabase
    .from("partners")
    .select(
      "id, code, name, kind, is_supplier, is_customer, tax_no, tax_office, contact_name, phone, email, address, currency, payment_terms_days, credit_limit, notes, archived_at",
      { count: "exact" },
    )
    .eq("org_id", orgId)
    .eq(role === "supplier" ? "is_supplier" : "is_customer", true)
    .order(lp.sort ?? "name", { ascending: lp.dir === "asc" })
    .range(from, to);
  query = lp.archived ? query.not("archived_at", "is", null) : query.is("archived_at", null);
  if (lp.q) {
    const p = ilikePattern(lp.q);
    query = query.or(`name.ilike.${p},code.ilike.${p},tax_no.ilike.${p}`);
  }
  const { data, count, error } = await query;
  if (error) throw error;

  const ids = data.map((p) => p.id);
  const { data: balances } = ids.length
    ? await supabase.from("v_partner_balances").select("partner_id, receivable, payable").in("partner_id", ids)
    : { data: [] };
  const byId = new Map((balances ?? []).map((b) => [b.partner_id, b]));
  const rows: PartnerRow[] = data.map((p) => {
    const b = byId.get(p.id);
    return {
      ...p,
      address: (p.address ?? null) as PartnerRow["address"],
      balance: Number((role === "supplier" ? b?.payable : b?.receivable) ?? 0),
    };
  });
  return { rows, total: count ?? 0 };
}
