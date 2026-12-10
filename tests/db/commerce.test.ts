import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { insert, patch, rpc, select, serviceDelete, setupOrg, signIn } from "./helpers";

/** Partners → PO → goods receipt, SO → reservation → shipment, returns, invoices, payments. */

let token = "";
let ctx: Awaited<ReturnType<typeof setupOrg>>;
let supplierId = "";
let customerId = "";
let v1 = "";

const onHand = async (variantId: string) => {
  const r = await select<{ on_hand: number }[]>(token, `stock_levels?variant_id=eq.${variantId}&select=on_hand`);
  return r.data.reduce((s, x) => s + Number(x.on_hand), 0);
};
const reserved = async (variantId: string) => {
  const r = await select<{ reserved: number }[]>(token, `stock_costs?variant_id=eq.${variantId}&select=reserved`);
  return Number(r.data[0]?.reserved ?? 0);
};
const one = async <T>(query: string) => (await select<T[]>(token, query)).data[0];

beforeAll(async () => {
  token = await signIn();
  ctx = await setupOrg(token, "commerce-test");
  const s = await insert<{ id: string }[]>(token, "partners", { org_id: ctx.orgId, name: "Tedarikçi A", is_supplier: true, payment_terms_days: 30 });
  expect(s.error, JSON.stringify(s.error)).toBeUndefined();
  supplierId = s.data[0].id;
  const c = await insert<{ id: string }[]>(token, "partners", { org_id: ctx.orgId, name: "Müşteri B", is_customer: true });
  customerId = c.data[0].id;
  v1 = await ctx.variant(`PO-${ctx.suffix}`, {}, { cost_price: 8, sale_price: 15 });
});

afterAll(async () => {
  if (ctx?.orgId) await serviceDelete(`organizations?id=eq.${ctx.orgId}`);
});

describe("commerce", () => {
  let poId = "";
  let soId = "";

  it("creates a draft PO with totals and default prices", async () => {
    const res = await rpc<string>(token, "po_save", {
      p: {
        org_id: ctx.orgId, supplier_id: supplierId, warehouse_id: ctx.warehouseId,
        lines: [{ variant_id: v1, qty: 10, unit_price: 10, tax_rate: 20 }, { variant_id: v1, qty: 5, discount_pct: 10, tax_rate: 20 }],
      },
    });
    expect(res.error, JSON.stringify(res.error)).toBeUndefined();
    poId = res.data;
    const po = await one<{ subtotal: number; tax_total: number; total: number; status: string; number: string }>(
      `purchase_orders?id=eq.${poId}&select=subtotal,tax_total,total,status,number`);
    // 10×10 + 5×8×0.9 = 136 ; VAT 27.2
    expect(Number(po.subtotal)).toBeCloseTo(136, 4);
    expect(Number(po.tax_total)).toBeCloseTo(27.2, 4);
    expect(Number(po.total)).toBeCloseTo(163.2, 4);
    expect(po.status).toBe("draft");
    expect(po.number).toMatch(/^PO-/);
  });

  it("rejects receiving a draft and over-receiving", async () => {
    const lines = await select<{ id: string; line_no: number }[]>(token, `purchase_order_lines?po_id=eq.${poId}&select=id,line_no&order=line_no`);
    const draft = await rpc(token, "po_receive", { p: { po_id: poId, lines: [{ po_line_id: lines.data[0].id, qty: 1, location_id: ctx.locationId }] } });
    expect(draft.error?.code).toBe("ST003");
    expect((await rpc(token, "po_set_status", { p_po_id: poId, p_action: "order" })).error).toBeUndefined();
    const over = await rpc(token, "po_receive", { p: { po_id: poId, lines: [{ po_line_id: lines.data[0].id, qty: 11, location_id: ctx.locationId }] } });
    expect(over.error?.code).toBe("ST003");
  });

  it("receives partially at net cost, then fully", async () => {
    const lines = await select<{ id: string; line_no: number }[]>(token, `purchase_order_lines?po_id=eq.${poId}&select=id,line_no&order=line_no`);
    const key = `gr-${ctx.suffix}`;
    const r1 = await rpc<string>(token, "po_receive", {
      p: { po_id: poId, idempotency_key: key, lines: [{ po_line_id: lines.data[0].id, qty: 6, location_id: ctx.locationId }] },
    });
    expect(r1.error, JSON.stringify(r1.error)).toBeUndefined();
    const again = await rpc<string>(token, "po_receive", {
      p: { po_id: poId, idempotency_key: key, lines: [{ po_line_id: lines.data[0].id, qty: 6, location_id: ctx.locationId }] },
    });
    expect(again.data).toBe(r1.data);
    expect(await onHand(v1)).toBe(6);
    expect((await one<{ status: string }>(`purchase_orders?id=eq.${poId}&select=status`)).status).toBe("partial");

    const r2 = await rpc(token, "po_receive", {
      p: { po_id: poId, lines: [
        { po_line_id: lines.data[0].id, qty: 4, location_id: ctx.locationId },
        { po_line_id: lines.data[1].id, qty: 5, location_id: ctx.locationId },
      ] },
    });
    expect(r2.error, JSON.stringify(r2.error)).toBeUndefined();
    expect(await onHand(v1)).toBe(15);
    expect((await one<{ status: string }>(`purchase_orders?id=eq.${poId}&select=status`)).status).toBe("received");
    // WAC: (10×10 + 5×7.2) / 15 = 9.0667
    const cost = await one<{ avg_cost: number }>(`stock_costs?variant_id=eq.${v1}&select=avg_cost`);
    expect(Number(cost.avg_cost)).toBeCloseTo(136 / 15, 4);
  });

  it("reserves on confirm (partial when short) and blocks reserved stock from other orders", async () => {
    const res = await rpc<string>(token, "so_save", {
      p: { org_id: ctx.orgId, customer_id: customerId, warehouse_id: ctx.warehouseId, lines: [{ variant_id: v1, qty: 12 }] },
    });
    expect(res.error, JSON.stringify(res.error)).toBeUndefined();
    soId = res.data;
    const line = await one<{ unit_price: number }>(`sales_order_lines?so_id=eq.${soId}&select=unit_price`);
    expect(Number(line.unit_price)).toBe(15);
    expect((await rpc(token, "so_confirm", { p_so_id: soId })).error).toBeUndefined();
    expect(await reserved(v1)).toBe(12);

    const other = await rpc<string>(token, "so_save", {
      p: { org_id: ctx.orgId, customer_id: customerId, warehouse_id: ctx.warehouseId, lines: [{ variant_id: v1, qty: 5 }] },
    });
    await rpc(token, "so_confirm", { p_so_id: other.data });
    const otherLine = await one<{ reserved_qty: number }>(`sales_order_lines?so_id=eq.${other.data}&select=reserved_qty`);
    expect(Number(otherLine.reserved_qty)).toBe(3);
    expect(await reserved(v1)).toBe(15);
    expect((await rpc(token, "so_set_status", { p_so_id: other.data, p_action: "cancel" })).error).toBeUndefined();
    expect(await reserved(v1)).toBe(12);
  });

  it("ships, consumes reservation and stock", async () => {
    const line = await one<{ id: string }>(`sales_order_lines?so_id=eq.${soId}&select=id`);
    const over = await rpc(token, "so_ship", { p: { so_id: soId, lines: [{ so_line_id: line.id, qty: 13, location_id: ctx.locationId }] } });
    expect(over.error?.code).toBe("ST003");
    const sh = await rpc<string>(token, "so_ship", { p: { so_id: soId, lines: [{ so_line_id: line.id, qty: 10, location_id: ctx.locationId }] } });
    expect(sh.error, JSON.stringify(sh.error)).toBeUndefined();
    expect(await onHand(v1)).toBe(5);
    expect(await reserved(v1)).toBe(2);
    expect((await one<{ status: string }>(`sales_orders?id=eq.${soId}&select=status`)).status).toBe("partial");
    const shl = await one<{ total_cost: number }>(`shipment_lines?shipment_id=eq.${sh.data}&select=total_cost`);
    expect(Number(shl.total_cost)).toBeCloseTo(10 * (136 / 15), 2);
  });

  it("blocks reversing order-created movements", async () => {
    const mov = await one<{ id: string }>(`stock_movements?variant_id=eq.${v1}&source_doc_type=eq.shipment&select=id`);
    const rev = await rpc(token, "stock_reverse_movement", { p_movement_id: mov.id, p_reason: "x" });
    expect(rev.error?.code).toBe("ST003");
  });

  it("takes customer returns back at shipment cost (restock) or scraps them", async () => {
    const line = await one<{ id: string }>(`sales_order_lines?so_id=eq.${soId}&select=id`);
    const ret = await rpc<string>(token, "return_post", {
      p: {
        org_id: ctx.orgId, direction: "customer", partner_id: customerId, warehouse_id: ctx.warehouseId, so_id: soId,
        lines: [
          { variant_id: v1, location_id: ctx.locationId, qty: 2, so_line_id: line.id, disposition: "restock" },
          { variant_id: v1, location_id: ctx.locationId, qty: 1, so_line_id: line.id, disposition: "scrap" },
        ],
      },
    });
    expect(ret.error, JSON.stringify(ret.error)).toBeUndefined();
    expect(await onHand(v1)).toBe(7);
    const sol = await one<{ returned_qty: number }>(`sales_order_lines?id=eq.${line.id}&select=returned_qty`);
    expect(Number(sol.returned_qty)).toBe(3);
    const tooMany = await rpc(token, "return_post", {
      p: { org_id: ctx.orgId, direction: "customer", partner_id: customerId, warehouse_id: ctx.warehouseId, so_id: soId,
        lines: [{ variant_id: v1, location_id: ctx.locationId, qty: 8, so_line_id: line.id }] },
    });
    expect(tooMany.error?.code).toBe("ST003");
  });

  it("invoices delivered quantities and tracks payments", async () => {
    const inv = await rpc<string>(token, "invoice_from_order", { p_type: "sales", p_order_id: soId });
    expect(inv.error, JSON.stringify(inv.error)).toBeUndefined();
    const lines = await select<{ qty: number }[]>(token, `invoice_lines?invoice_id=eq.${inv.data}&select=qty`);
    expect(Number(lines.data[0].qty)).toBe(7); // shipped 10 − returned 3
    const head = await one<{ total: number; status: string; number: string }>(`invoices?id=eq.${inv.data}&select=total,status,number`);
    expect(Number(head.total)).toBeCloseTo(7 * 15 * 1.2, 4);
    expect(head.number).toMatch(/^INV-/);

    const early = await rpc(token, "payment_record", { p: { invoice_id: inv.data, amount: 10 } });
    expect(early.error?.code).toBe("ST003");
    expect((await rpc(token, "invoice_set_status", { p_invoice_id: inv.data, p_action: "issue" })).error).toBeUndefined();
    const second = await rpc(token, "invoice_from_order", { p_type: "sales", p_order_id: soId });
    expect(second.error?.code).toBe("ST003");

    expect((await rpc(token, "payment_record", { p: { invoice_id: inv.data, amount: 50, method: "cash" } })).error).toBeUndefined();
    expect((await one<{ status: string }>(`invoices?id=eq.${inv.data}&select=status`)).status).toBe("partially_paid");
    const over = await rpc(token, "payment_record", { p: { invoice_id: inv.data, amount: 1000 } });
    expect(over.error?.code).toBe("22023");
    expect((await rpc(token, "payment_record", { p: { invoice_id: inv.data, amount: 7 * 15 * 1.2 - 50 } })).error).toBeUndefined();
    expect((await one<{ status: string }>(`invoices?id=eq.${inv.data}&select=status`)).status).toBe("paid");
    const voidPaid = await rpc(token, "invoice_set_status", { p_invoice_id: inv.data, p_action: "void" });
    expect(voidPaid.error?.code).toBe("ST003");
  });

  it("closes an order and releases the remaining reservation", async () => {
    expect((await rpc(token, "so_set_status", { p_so_id: soId, p_action: "close" })).error).toBeUndefined();
    expect(await reserved(v1)).toBe(0);
  });

  it("returns goods to the supplier", async () => {
    const pol = await one<{ id: string }>(`purchase_order_lines?po_id=eq.${poId}&line_no=eq.1&select=id`);
    const ret = await rpc(token, "return_post", {
      p: { org_id: ctx.orgId, direction: "supplier", partner_id: supplierId, warehouse_id: ctx.warehouseId, po_id: poId,
        lines: [{ variant_id: v1, location_id: ctx.locationId, qty: 2, po_line_id: pol.id }] },
    });
    expect(ret.error, JSON.stringify(ret.error)).toBeUndefined();
    expect(await onHand(v1)).toBe(5);
  });

  it("denies direct writes to documents and payments", async () => {
    const po = await patch(token, `purchase_orders?id=eq.${poId}`, { status: "draft" });
    expect(po.status).toBeGreaterThanOrEqual(400);
    const so = await insert(token, "sales_orders", { org_id: ctx.orgId, number: "X", customer_id: customerId, warehouse_id: ctx.warehouseId, currency: "TRY" });
    expect(so.status).toBeGreaterThanOrEqual(400);
    const pay = await insert(token, "payments", { org_id: ctx.orgId, number: "X", invoice_id: poId, partner_id: customerId, amount: 1, currency: "TRY" });
    expect(pay.status).toBeGreaterThanOrEqual(400);
  });

  it("keeps the ledger invariant", async () => {
    const mov = await select<{ qty: number }[]>(token, `stock_movements?variant_id=eq.${v1}&select=qty`);
    expect(mov.data.reduce((s, m) => s + Number(m.qty), 0)).toBe(await onHand(v1));
  });
});
