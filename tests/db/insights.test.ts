import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { insert, rpc, select, serviceDelete, setupOrg, signIn } from "./helpers";

/** Bulk import, reports and organization settings. */

type ImportResult = { ok: boolean; dry_run: boolean; created: number; updated: number; errors: { row: number; field: string; code: string }[] };

let token = "";
let ctx: Awaited<ReturnType<typeof setupOrg>>;
let whCode = "";

const day = (offset: number) => {
  const d = new Date(Date.now() + offset * 86_400_000);
  return d.toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" });
};
const FROM = day(-1);
const TO = day(1);

beforeAll(async () => {
  token = await signIn();
  ctx = await setupOrg(token, "insights-test");
  const wh = await select<{ code: string }[]>(token, `warehouses?id=eq.${ctx.warehouseId}&select=code`);
  whCode = wh.data[0].code;
});

afterAll(async () => {
  if (ctx?.orgId) await serviceDelete(`organizations?id=eq.${ctx.orgId}`);
});

describe("import", () => {
  const skuA = () => `IMP-A-${ctx.suffix}`;
  const skuB = () => `IMP-B-${ctx.suffix}`;

  it("reports every row error and writes nothing", async () => {
    const res = await rpc<ImportResult>(token, "import_products", {
      p_org: ctx.orgId, p_dry_run: false,
      p_rows: [
        { sku: skuA(), name: "Ürün A", uom: "YOK" },
        { sku: skuA(), name: "Ürün A tekrar" },
        { sku: "", name: "SKU yok" },
        { sku: skuB(), name: "Ürün B", sale_price: "abc" },
      ],
    });
    expect(res.error, JSON.stringify(res.error)).toBeUndefined();
    expect(res.data.ok).toBe(false);
    const codes = res.data.errors.map((e) => `${e.row}:${e.field}:${e.code}`);
    expect(codes).toEqual(expect.arrayContaining(["1:uom:unknown_uom", "2:sku:duplicate_in_file", "3:sku:required", "4:sale_price:invalid_number"]));
    const v = await select<unknown[]>(token, `product_variants?org_id=eq.${ctx.orgId}&sku=like.IMP-*&select=id`);
    expect(v.data).toHaveLength(0);
  });

  it("previews, then creates products with category path, brand, barcode and tax", async () => {
    const rows = [
      { sku: skuA(), name: "Ürün A", category: "Gıda > Süt", brand: "Marka X", barcode: `869${Date.now()}`.slice(0, 13), cost_price: 5, sale_price: 10, tax_rate: 20, reorder_point: 2 },
      { sku: skuB(), name: "Ürün B", category: "Gıda > Süt", uom: "adet", cost_price: 4 },
    ];
    const preview = await rpc<ImportResult>(token, "import_products", { p_org: ctx.orgId, p_rows: rows, p_dry_run: true });
    expect(preview.data).toMatchObject({ ok: true, dry_run: true, created: 2, updated: 0 });
    expect((await select<unknown[]>(token, `product_variants?org_id=eq.${ctx.orgId}&sku=like.IMP-*&select=id`)).data).toHaveLength(0);

    const res = await rpc<ImportResult>(token, "import_products", { p_org: ctx.orgId, p_rows: rows, p_dry_run: false });
    expect(res.data).toMatchObject({ ok: true, created: 2, updated: 0 });

    const cats = await select<{ id: string; parent_id: string | null; name: string }[]>(token, `categories?org_id=eq.${ctx.orgId}&select=id,parent_id,name`);
    const sut = cats.data.find((c) => c.name === "Süt");
    const gida = cats.data.find((c) => c.name === "Gıda");
    expect(sut?.parent_id).toBe(gida?.id);
    expect(cats.data.filter((c) => c.name === "Süt")).toHaveLength(1);

    const a = await select<{ sale_price: number; reorder_point: number; product: { brand_id: string | null; tax_rate_id: string | null } }[]>(
      token, `product_variants?sku=eq.${skuA()}&org_id=eq.${ctx.orgId}&select=sale_price,reorder_point,product:products(brand_id,tax_rate_id)`);
    expect(Number(a.data[0].sale_price)).toBe(10);
    expect(Number(a.data[0].reorder_point)).toBe(2);
    expect(a.data[0].product.brand_id).not.toBeNull();
    expect(a.data[0].product.tax_rate_id).not.toBeNull();
    expect((await select<unknown[]>(token, `product_barcodes?org_id=eq.${ctx.orgId}&select=id`)).data).toHaveLength(1);
  });

  it("updates an existing SKU on re-import", async () => {
    const res = await rpc<ImportResult>(token, "import_products", {
      p_org: ctx.orgId, p_dry_run: false, p_rows: [{ sku: skuA().toLowerCase(), sale_price: 12 }],
    });
    expect(res.data).toMatchObject({ ok: true, created: 0, updated: 1 });
    const a = await select<{ sale_price: number }[]>(token, `product_variants?sku=eq.${skuA()}&org_id=eq.${ctx.orgId}&select=sale_price`);
    expect(Number(a.data[0].sale_price)).toBe(12);
  });

  it("imports opening stock per warehouse and rejects unknown references", async () => {
    const bad = await rpc<ImportResult>(token, "import_opening_stock", {
      p_org: ctx.orgId, p_dry_run: false,
      p_rows: [{ sku: "NOPE", warehouse: whCode, qty: 1 }, { sku: skuA(), warehouse: "NOPE", qty: 1 }, { sku: skuA(), warehouse: whCode, qty: 0 }],
    });
    expect(bad.data.errors.map((e) => `${e.row}:${e.code}`)).toEqual(
      expect.arrayContaining(["1:unknown_sku", "2:unknown_warehouse", "3:invalid_number"]));

    const res = await rpc<ImportResult>(token, "import_opening_stock", {
      p_org: ctx.orgId, p_dry_run: false,
      p_rows: [{ sku: skuA(), warehouse: whCode, qty: 10 }, { sku: skuB(), warehouse: whCode.toLowerCase(), qty: 6, unit_cost: 4 }],
    });
    expect(res.error, JSON.stringify(res.error)).toBeUndefined();
    expect(res.data.ok).toBe(true);
    const s = await select<{ sku: string; on_hand: number; avg_cost: number }[]>(
      token, `v_stock_by_variant?org_id=eq.${ctx.orgId}&select=sku,on_hand,avg_cost`);
    const a = s.data.find((r) => r.sku === skuA())!;
    expect(Number(a.on_hand)).toBe(10);
    expect(Number(a.avg_cost)).toBe(5); // defaults to the variant cost price
    expect(Number(s.data.find((r) => r.sku === skuB())!.on_hand)).toBe(6);
  });

  it("imports partners, matching on code", async () => {
    const code = `C-${ctx.suffix}`;
    const missingRole = await rpc<ImportResult>(token, "import_partners", { p_org: ctx.orgId, p_dry_run: true, p_rows: [{ name: "Rolsüz" }] });
    expect(missingRole.data.errors[0]).toMatchObject({ row: 1, field: "role", code: "required" });

    const first = await rpc<ImportResult>(token, "import_partners", {
      p_org: ctx.orgId, p_dry_run: false, p_rows: [{ code, name: "Cari 1", is_customer: true, payment_terms_days: 15, address: "İstanbul" }],
    });
    expect(first.data).toMatchObject({ ok: true, created: 1 });
    const second = await rpc<ImportResult>(token, "import_partners", {
      p_org: ctx.orgId, p_dry_run: false, p_rows: [{ code, name: "Cari 1 A.Ş.", is_supplier: true }],
    });
    expect(second.data).toMatchObject({ ok: true, created: 0, updated: 1 });
    const p = await select<{ name: string; is_supplier: boolean; is_customer: boolean; payment_terms_days: number }[]>(
      token, `partners?org_id=eq.${ctx.orgId}&code=eq.${code}&select=name,is_supplier,is_customer,payment_terms_days`);
    expect(p.data[0]).toMatchObject({ name: "Cari 1 A.Ş.", is_supplier: true, is_customer: true, payment_terms_days: 15 });
  });
});

describe("reports", () => {
  let customerId = "";
  let variantA = "";

  beforeAll(async () => {
    const c = await insert<{ id: string }[]>(token, "partners", { org_id: ctx.orgId, name: "Rapor Müşterisi", is_customer: true });
    customerId = c.data[0].id;
    const v = await select<{ id: string }[]>(token, `product_variants?sku=eq.IMP-A-${ctx.suffix}&org_id=eq.${ctx.orgId}&select=id`);
    variantA = v.data[0].id;
    // Sell 4 × 10 (net), ship 4, then take 1 back into stock.
    const so = await rpc<string>(token, "so_save", {
      p: { org_id: ctx.orgId, customer_id: customerId, warehouse_id: ctx.warehouseId, lines: [{ variant_id: variantA, qty: 4, unit_price: 10, tax_rate: 20 }] },
    });
    expect(so.error, JSON.stringify(so.error)).toBeUndefined();
    await rpc(token, "so_confirm", { p_so_id: so.data });
    const line = await select<{ id: string }[]>(token, `sales_order_lines?so_id=eq.${so.data}&select=id`);
    const sh = await rpc(token, "so_ship", { p: { so_id: so.data, lines: [{ so_line_id: line.data[0].id, qty: 4, location_id: ctx.locationId }] } });
    expect(sh.error, JSON.stringify(sh.error)).toBeUndefined();
    const ret = await rpc(token, "return_post", {
      p: { org_id: ctx.orgId, direction: "customer", partner_id: customerId, warehouse_id: ctx.warehouseId, so_id: so.data,
           lines: [{ variant_id: variantA, location_id: ctx.locationId, qty: 1, so_line_id: line.data[0].id, disposition: "restock" }] },
    });
    expect(ret.error, JSON.stringify(ret.error)).toBeUndefined();
  });

  it("computes margin net of returns", async () => {
    const res = await rpc<{ variant_id: string; qty: number; revenue: number; cost: number; margin: number; margin_pct: number }[]>(
      token, "report_margin", { p_org: ctx.orgId, p_from: FROM, p_to: TO });
    expect(res.error, JSON.stringify(res.error)).toBeUndefined();
    const row = res.data.find((r) => r.variant_id === variantA)!;
    expect(Number(row.qty)).toBe(3);
    expect(Number(row.revenue)).toBeCloseTo(30, 4);
    expect(Number(row.cost)).toBeCloseTo(15, 4);
    expect(Number(row.margin)).toBeCloseTo(15, 4);
    expect(Number(row.margin_pct)).toBe(50);
  });

  it("returns KPIs, a daily series and turnover consistent with the ledger", async () => {
    const k = await rpc<Record<string, number>>(token, "report_kpis", { p_org: ctx.orgId, p_from: FROM, p_to: TO });
    expect(k.error, JSON.stringify(k.error)).toBeUndefined();
    expect(Number(k.data.revenue)).toBeCloseTo(30, 4);
    expect(Number(k.data.margin)).toBeCloseTo(15, 4);
    expect(Number(k.data.open_so)).toBe(0);
    // A: 10 - 4 + 1 = 7 × 5 ; B: 6 × 4
    expect(Number(k.data.stock_value)).toBeCloseTo(59, 4);

    const series = await rpc<{ day: string; revenue: number }[]>(token, "report_sales_series", { p_org: ctx.orgId, p_from: FROM, p_to: TO });
    expect(series.data).toHaveLength(3);
    expect(series.data.reduce((s, r) => s + Number(r.revenue), 0)).toBeCloseTo(30, 4);

    const t = await rpc<{ variant_id: string; out_qty: number; cogs: number; turnover: number }[]>(
      token, "report_turnover", { p_org: ctx.orgId, p_from: FROM, p_to: TO });
    const a = t.data.find((r) => r.variant_id === variantA)!;
    expect(Number(a.out_qty)).toBe(4);
    expect(Number(a.cogs)).toBeCloseTo(20, 4);
    expect(Number(a.turnover)).toBeCloseTo(20 / 35, 2);

    const val = await rpc<{ value: number }[]>(token, "report_valuation", { p_org: ctx.orgId });
    expect(val.data.reduce((s, r) => s + Number(r.value), 0)).toBeCloseTo(59, 4);

    const dead = await rpc<unknown[]>(token, "report_dead_stock", { p_org: ctx.orgId, p_days: 30 });
    expect(dead.data).toHaveLength(0);
  });
});

describe("organization settings", () => {
  it("validates features and blocks a valuation change after movements", async () => {
    const bad = await rpc(token, "org_update_settings", { p_org: ctx.orgId, p: { features: { teleport: true } } });
    expect(bad.error?.code).toBe("22023");
    const tz = await rpc(token, "org_update_settings", { p_org: ctx.orgId, p: { timezone: "Mars/Olympus" } });
    expect(tz.error?.code).toBe("22023");
    const fifo = await rpc(token, "org_update_settings", { p_org: ctx.orgId, p: { valuation_method: "fifo" } });
    expect(fifo.error?.code).toBe("ST003");
  });

  it("applies an industry preset and toggles modules", async () => {
    const res = await rpc(token, "org_update_settings", {
      p_org: ctx.orgId, p: { industry_preset: "food_pharma", apply_preset: true, allow_negative_stock: true, name: "Yeni Ad Testi" },
    });
    expect(res.error, JSON.stringify(res.error)).toBeUndefined();
    const org = await select<{ industry_preset: string; name: string; settings: { features: Record<string, boolean>; allow_negative_stock: boolean } }[]>(
      token, `organizations?id=eq.${ctx.orgId}&select=industry_preset,name,settings`);
    expect(org.data[0].industry_preset).toBe("food_pharma");
    expect(org.data[0].name).toBe("Yeni Ad Testi");
    expect(org.data[0].settings.features.expiry).toBe(true);
    expect(org.data[0].settings.allow_negative_stock).toBe(true);

    const off = await rpc(token, "org_update_settings", { p_org: ctx.orgId, p: { features: { expiry: false, bom: true } } });
    expect(off.error, JSON.stringify(off.error)).toBeUndefined();
    const after = await select<{ settings: { features: Record<string, boolean> } }[]>(token, `organizations?id=eq.${ctx.orgId}&select=settings`);
    expect(after.data[0].settings.features).toMatchObject({ expiry: false, bom: true, lots: true });
  });
});
