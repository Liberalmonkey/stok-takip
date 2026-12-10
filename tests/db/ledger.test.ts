import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { del, insert, patch, rpc, select, serviceDelete, signIn } from "./helpers";

/**
 * Stock ledger integration tests (cloud Supabase, user JWT, RLS on).
 * A throwaway organization is created per run and deleted afterwards.
 */

let token = "";
let orgId = "";
let warehouseId = "";
let locA = "";
let locB = "";
let uomId = "";
const suffix = Date.now().toString(36);

async function createVariant(sku: string, extra: object = {}) {
  const res = await rpc<string>(token, "save_product", {
    p: {
      org_id: orgId, name: `Test ${sku}`, type: "stocked", base_uom_id: uomId, tracking: "none",
      track_expiry: false, is_active: true, variants: [{ sku, cost_price: 0, sale_price: 0 }], ...extra,
    },
  });
  expect(res.error, JSON.stringify(res.error)).toBeUndefined();
  const v = await select<{ id: string }[]>(token, `product_variants?product_id=eq.${res.data}&select=id`);
  return v.data[0].id;
}

const post = (kind: string, lines: object[], extra: object = {}) =>
  rpc<string>(token, "stock_post_document", { p: { org_id: orgId, warehouse_id: warehouseId, kind, lines, ...extra } });

async function onHand(variantId: string, locationId?: string) {
  const q = `stock_levels?variant_id=eq.${variantId}${locationId ? `&location_id=eq.${locationId}` : ""}&select=on_hand`;
  const res = await select<{ on_hand: number }[]>(token, q);
  return res.data.reduce((s, r) => s + Number(r.on_hand), 0);
}

async function ledgerSum(variantId: string) {
  const res = await select<{ qty: number }[]>(token, `stock_movements?variant_id=eq.${variantId}&select=qty`);
  return res.data.reduce((s, r) => s + Number(r.qty), 0);
}

async function avgCost(variantId: string) {
  const res = await select<{ avg_cost: number }[]>(token, `stock_costs?variant_id=eq.${variantId}&select=avg_cost`);
  return Number(res.data[0]?.avg_cost ?? 0);
}

beforeAll(async () => {
  token = await signIn();
  const org = await rpc<{ id: string }>(token, "create_organization", {
    p_name: `Ledger Test ${suffix}`, p_slug: `ledger-test-${suffix}`, p_industry: "general", p_currency: "TRY",
  });
  expect(org.error, JSON.stringify(org.error)).toBeUndefined();
  orgId = org.data.id;
  const wh = await select<{ id: string }[]>(token, `warehouses?org_id=eq.${orgId}&select=id`);
  warehouseId = wh.data[0].id;
  const loc = await select<{ id: string }[]>(token, `locations?warehouse_id=eq.${warehouseId}&is_default=eq.true&select=id`);
  locA = loc.data[0].id;
  const b = await insert<{ id: string }[]>(token, "locations", { org_id: orgId, warehouse_id: warehouseId, code: "B-01", type: "bin" });
  expect(b.error, JSON.stringify(b.error)).toBeUndefined();
  locB = b.data[0].id;
  const uom = await select<{ id: string }[]>(token, `uoms?org_id=eq.${orgId}&code=eq.ADET&select=id`);
  uomId = uom.data[0].id;
});

afterAll(async () => {
  if (orgId) await serviceDelete(`organizations?id=eq.${orgId}`);
});

describe("stock ledger", () => {
  let v1 = "";

  it("receipts update on_hand and weighted average cost", async () => {
    v1 = await createVariant(`WAC-${suffix}`);
    expect((await post("receipt", [{ variant_id: v1, location_id: locA, qty: 10, unit_cost: 5 }])).error).toBeUndefined();
    expect((await post("receipt", [{ variant_id: v1, location_id: locA, qty: 10, unit_cost: 7 }])).error).toBeUndefined();
    expect(await onHand(v1)).toBe(20);
    expect(await avgCost(v1)).toBeCloseTo(6, 4);
  });

  it("issues at average cost and keeps the average", async () => {
    const res = await post("issue", [{ variant_id: v1, location_id: locA, qty: 5 }]);
    expect(res.error).toBeUndefined();
    const mov = await select<{ unit_cost: number; qty: number }[]>(
      token, `stock_movements?source_doc_id=eq.${res.data}&select=unit_cost,qty`);
    expect(Number(mov.data[0].qty)).toBe(-5);
    expect(Number(mov.data[0].unit_cost)).toBeCloseTo(6, 4);
    expect(await avgCost(v1)).toBeCloseTo(6, 4);
  });

  it("rejects issues beyond available stock", async () => {
    const res = await post("issue", [{ variant_id: v1, location_id: locA, qty: 1000 }]);
    expect(res.error?.code).toBe("ST001");
    expect(await onHand(v1)).toBe(15);
  });

  it("serializes concurrent issues without going negative", async () => {
    const results = await Promise.all(
      Array.from({ length: 10 }, () => post("issue", [{ variant_id: v1, location_id: locA, qty: 2 }])),
    );
    const ok = results.filter((r) => !r.error).length;
    const insufficient = results.filter((r) => r.error?.code === "ST001").length;
    expect(ok).toBe(7);
    expect(insufficient).toBe(3);
    expect(await onHand(v1)).toBe(1);
  });

  it("is idempotent per idempotency key", async () => {
    const key = `idem-${suffix}`;
    const a = await post("receipt", [{ variant_id: v1, location_id: locA, qty: 4, unit_cost: 6 }], { idempotency_key: key });
    const b = await post("receipt", [{ variant_id: v1, location_id: locA, qty: 4, unit_cost: 6 }], { idempotency_key: key });
    expect(a.data).toBe(b.data);
    expect(await onHand(v1)).toBe(5);
  });

  it("adjusts to a target quantity (set mode)", async () => {
    const res = await post("adjustment", [{ variant_id: v1, location_id: locA, qty: 12, mode: "set" }], { reason_code: "correction" });
    expect(res.error).toBeUndefined();
    expect(await onHand(v1)).toBe(12);
  });

  it("reverses a movement by appending, never editing", async () => {
    const doc = await post("receipt", [{ variant_id: v1, location_id: locA, qty: 3, unit_cost: 6 }]);
    const mov = await select<{ id: string }[]>(token, `stock_movements?source_doc_id=eq.${doc.data}&select=id`);
    expect(await onHand(v1)).toBe(15);
    const rev = await rpc<string>(token, "stock_reverse_movement", { p_movement_id: mov.data[0].id, p_reason: "test" });
    expect(rev.error).toBeUndefined();
    expect(await onHand(v1)).toBe(12);
    const again = await rpc(token, "stock_reverse_movement", { p_movement_id: mov.data[0].id });
    expect(again.error?.code).toBe("ST003");
  });

  it("transfers between locations via dispatch and receive", async () => {
    const tr = await rpc<string>(token, "stock_transfer_create", {
      p: {
        org_id: orgId, from_warehouse_id: warehouseId, to_warehouse_id: warehouseId,
        lines: [{ variant_id: v1, from_location_id: locA, to_location_id: locB, qty: 5 }],
      },
    });
    expect(tr.error, JSON.stringify(tr.error)).toBeUndefined();
    expect((await rpc(token, "stock_transfer_dispatch", { p_transfer_id: tr.data })).error).toBeUndefined();
    expect(await onHand(v1, locA)).toBe(7);
    expect(await onHand(v1, locB)).toBe(0);
    expect((await rpc(token, "stock_transfer_receive", { p_transfer_id: tr.data })).error).toBeUndefined();
    expect(await onHand(v1, locB)).toBe(5);
    expect(await avgCost(v1)).toBeCloseTo(6, 4);
    const twice = await rpc(token, "stock_transfer_receive", { p_transfer_id: tr.data });
    expect(twice.error?.code).toBe("ST003");
  });

  it("posts count variances", async () => {
    const c = await rpc<string>(token, "stock_count_create", { p: { org_id: orgId, warehouse_id: warehouseId } });
    expect(c.error, JSON.stringify(c.error)).toBeUndefined();
    const lines = await select<{ id: string; location_id: string; snapshot_qty: number }[]>(
      token, `stock_count_lines?count_id=eq.${c.data}&select=id,location_id,snapshot_qty`);
    expect(lines.data.length).toBe(2);
    for (const l of lines.data) {
      const upd = await patch(token, `stock_count_lines?id=eq.${l.id}`, { counted_qty: l.location_id === locA ? 6 : 5 });
      expect(upd.error, JSON.stringify(upd.error)).toBeUndefined();
    }
    expect((await rpc(token, "stock_count_post", { p_count_id: c.data })).error).toBeUndefined();
    expect(await onHand(v1, locA)).toBe(6);
    expect(await onHand(v1, locB)).toBe(5);
    const closed = await patch(token, `stock_count_lines?id=eq.${lines.data[0].id}`, { counted_qty: 1 });
    expect(closed.error?.code).toBe("ST003");
  });

  it("keeps the ledger invariant: sum(movements) = on_hand", async () => {
    expect(await ledgerSum(v1)).toBe(await onHand(v1));
  });

  it("blocks direct writes to the ledger and projections", async () => {
    const ins = await insert(token, "stock_movements", {
      org_id: orgId, movement_type: "receipt", variant_id: v1, warehouse_id: warehouseId, location_id: locA, qty: 100, currency: "TRY",
    });
    expect(ins.status).toBeGreaterThanOrEqual(400);
    const upd = await patch(token, `stock_levels?variant_id=eq.${v1}`, { on_hand: 999 });
    expect(upd.status).toBeGreaterThanOrEqual(400);
    const rm = await del(token, `stock_movements?variant_id=eq.${v1}`);
    expect(rm.status).toBeGreaterThanOrEqual(400);
    expect(await onHand(v1)).toBe(11);
  });

  it("raises and resolves reorder alerts", async () => {
    const v = await createVariant(`RO-${suffix}`);
    await patch(token, `product_variants?id=eq.${v}`, { reorder_point: 5 });
    await post("receipt", [{ variant_id: v, location_id: locA, qty: 4, unit_cost: 1 }]);
    let alerts = await select<{ resolved_at: string | null }[]>(token, `reorder_alerts?variant_id=eq.${v}&select=resolved_at`);
    expect(alerts.data.filter((a) => !a.resolved_at).length).toBe(1);
    await post("receipt", [{ variant_id: v, location_id: locA, qty: 10, unit_cost: 1 }]);
    alerts = await select(token, `reorder_alerts?variant_id=eq.${v}&select=resolved_at`);
    expect(alerts.data.filter((a) => !a.resolved_at).length).toBe(0);
  });

  it("requires lots for lot-tracked products and enforces serial counts", async () => {
    const lotV = await createVariant(`LOT-${suffix}`, { tracking: "lot", track_expiry: true });
    const noLot = await post("receipt", [{ variant_id: lotV, location_id: locA, qty: 5, unit_cost: 1 }]);
    expect(noLot.error?.code).toBe("ST002");
    const noExpiry = await post("receipt", [{ variant_id: lotV, location_id: locA, qty: 5, lot_no: "L1" }]);
    expect(noExpiry.error?.code).toBe("ST002");
    const ok = await post("receipt", [{ variant_id: lotV, location_id: locA, qty: 5, lot_no: "L1", expiry_date: "2027-06-30" }]);
    expect(ok.error, JSON.stringify(ok.error)).toBeUndefined();
    expect(await onHand(lotV)).toBe(5);

    const serV = await createVariant(`SER-${suffix}`, { tracking: "serial" });
    const bad = await post("receipt", [{ variant_id: serV, location_id: locA, qty: 2, serial_nos: ["S1"] }]);
    expect(bad.error?.code).toBe("ST002");
    const good = await post("receipt", [{ variant_id: serV, location_id: locA, qty: 2, serial_nos: ["S1", "S2"] }]);
    expect(good.error, JSON.stringify(good.error)).toBeUndefined();
    const dup = await post("receipt", [{ variant_id: serV, location_id: locA, qty: 1, serial_nos: ["S1"] }]);
    expect(dup.error?.code).toBe("ST002");
    const out = await post("issue", [{ variant_id: serV, location_id: locA, qty: 1, serial_nos: ["S2"] }]);
    expect(out.error, JSON.stringify(out.error)).toBeUndefined();
    expect(await onHand(serV)).toBe(1);
  });

  it("values issues FIFO when the organization uses FIFO", async () => {
    const org = await select<{ settings: Record<string, unknown> }[]>(token, `organizations?id=eq.${orgId}&select=settings`);
    const upd = await patch(token, `organizations?id=eq.${orgId}`, { settings: { ...org.data[0].settings, valuation_method: "fifo" } });
    expect(upd.error, JSON.stringify(upd.error)).toBeUndefined();
    const v = await createVariant(`FIFO-${suffix}`);
    await post("receipt", [{ variant_id: v, location_id: locA, qty: 10, unit_cost: 5 }]);
    await post("receipt", [{ variant_id: v, location_id: locA, qty: 10, unit_cost: 7 }]);
    const res = await post("issue", [{ variant_id: v, location_id: locA, qty: 15 }]);
    const mov = await select<{ unit_cost: number }[]>(token, `stock_movements?source_doc_id=eq.${res.data}&select=unit_cost`);
    expect(Number(mov.data[0].unit_cost)).toBeCloseTo((10 * 5 + 5 * 7) / 15, 4);
    expect(await avgCost(v)).toBeCloseTo(7, 4);
  });
});
