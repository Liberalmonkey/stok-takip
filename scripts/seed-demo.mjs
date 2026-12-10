#!/usr/bin/env node
/**
 * Creates a demo organization filled with realistic data for an industry preset.
 * Everything goes through the public RPCs with a normal user session (RLS + ledger rules apply),
 * so the demo looks exactly like data entered in the app.
 *
 *   pnpm seed:demo food_pharma
 *   pnpm seed:demo retail "Demo Mağaza"
 *
 * Signs in with SEED_EMAIL / SEED_PASSWORD (falls back to E2E_TEST_EMAIL / E2E_TEST_PASSWORD) from .env.local.
 * The user becomes the owner of the new organization. Delete it from Supabase when no longer needed.
 */
import { existsSync } from "node:fs";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const EMAIL = process.env.SEED_EMAIL ?? process.env.E2E_TEST_EMAIL;
const PASSWORD = process.env.SEED_PASSWORD ?? process.env.E2E_TEST_PASSWORD;

const PRESETS = ["general", "retail", "wholesale", "ecommerce", "manufacturing", "warehouse_3pl", "service_parts", "food_pharma"];
const LABELS = {
  general: "Genel", retail: "Perakende", wholesale: "Toptan", ecommerce: "E-ticaret", manufacturing: "Üretim",
  warehouse_3pl: "Depo 3PL", service_parts: "Servis & Yedek Parça", food_pharma: "Gıda İlaç",
};

// sku, name, category path, brand, uom, cost, sale, vat, reorder point, opening qty, lot (food only)
const CATALOGS = {
  fmcg: [
    ["DET-3KG", "Toz Deterjan 3 kg", "Temizlik > Çamaşır", "Parlak", "ADET", 145, 219.9, 20, 20, 60],
    ["BUL-SIVI-1L", "Bulaşık Deterjanı 1 L", "Temizlik > Mutfak", "Parlak", "ADET", 38, 64.9, 20, 30, 120],
    ["KAG-HAV-12", "Kağıt Havlu 12'li", "Kağıt Ürünleri", "Yumuşak", "PAKET", 92, 149.9, 20, 15, 40],
    ["TUV-KAG-32", "Tuvalet Kağıdı 32'li", "Kağıt Ürünleri", "Yumuşak", "PAKET", 180, 289.9, 20, 10, 8],
    ["SAB-SIVI-4L", "Sıvı Sabun 4 L", "Temizlik > Kişisel", "Ferah", "ADET", 75, 129.9, 20, 12, 25],
    ["COP-POS-50", "Çöp Poşeti 50'li", "Temizlik > Mutfak", "Güçlü", "PAKET", 22, 44.9, 20, 40, 150],
  ],
  apparel: [
    ["TSH-BYZ-M", "Basic Tişört Beyaz M", "Giyim > Üst", "Moda Line", "ADET", 120, 299.9, 10, 10, 35],
    ["TSH-SYH-L", "Basic Tişört Siyah L", "Giyim > Üst", "Moda Line", "ADET", 120, 299.9, 10, 10, 6],
    ["JEAN-SLIM-32", "Slim Fit Kot 32", "Giyim > Alt", "Denimco", "ADET", 380, 899.9, 10, 8, 22],
    ["SWT-GRI-L", "Kapüşonlu Sweatshirt Gri L", "Giyim > Üst", "Moda Line", "ADET", 290, 649.9, 10, 6, 14],
    ["KLK-BEJ", "Bere Bej", "Aksesuar", "Kışlık", "ADET", 60, 149.9, 10, 10, 40],
    ["CRP-SPOR-3", "Spor Çorap 3'lü", "Aksesuar", "Adım", "PAKET", 45, 119.9, 10, 20, 80],
  ],
  materials: [
    ["HAM-SAC-2MM", "Sac Levha 2 mm", "Hammadde > Metal", "Demirsan", "KG", 32, 48, 20, 500, 2400],
    ["HAM-PRF-40", "Kutu Profil 40x40", "Hammadde > Metal", "Demirsan", "M", 85, 120, 20, 200, 650],
    ["HAM-BOYA-GRI", "Elektrostatik Boya Gri", "Hammadde > Kimyasal", "Renkpro", "KG", 210, 290, 20, 50, 180],
    ["CIV-M8-30", "Cıvata M8x30", "Bağlantı Elemanı", "Sıkı", "ADET", 1.6, 3, 20, 2000, 9000],
    ["SOM-M8", "Somun M8", "Bağlantı Elemanı", "Sıkı", "ADET", 0.7, 1.5, 20, 2000, 1500],
    ["MAM-RAF-5", "Çelik Raf 5 Katlı", "Mamul", "Atölye", "ADET", 1450, 2490, 20, 10, 24],
  ],
  parts: [
    ["YP-FLT-YAG-01", "Yağ Filtresi Tip A", "Filtreler", "Filtrex", "ADET", 95, 180, 20, 20, 64],
    ["YP-FLT-HAVA-02", "Hava Filtresi Tip B", "Filtreler", "Filtrex", "ADET", 140, 260, 20, 15, 9],
    ["YP-RLM-6204", "Rulman 6204", "Rulmanlar", "Döner", "ADET", 48, 95, 20, 40, 210],
    ["YP-KYS-A42", "V Kayış A42", "Kayışlar", "Kayışsan", "ADET", 70, 135, 20, 20, 46],
    ["YP-CNT-KIT", "Conta Takımı", "Contalar", "Sızdırmaz", "PAKET", 210, 390, 20, 10, 18],
    ["SRV-SAAT", "Servis İşçiliği", "Hizmetler", "", "SAAT", 0, 850, 20, 0, 0, "service"],
  ],
  food: [
    ["SUT-1L", "Tam Yağlı Süt 1 L", "Süt Ürünleri > Süt", "Çiftlik", "ADET", 24, 39.9, 1, 60, 240, "L2612A", 12],
    ["YOG-1KG", "Yoğurt 1 kg", "Süt Ürünleri > Yoğurt", "Çiftlik", "ADET", 48, 79.9, 1, 40, 90, "L2612B", 20],
    ["PEY-BYZ-500", "Beyaz Peynir 500 g", "Süt Ürünleri > Peynir", "Çiftlik", "ADET", 105, 169.9, 1, 25, 70, "L2611C", 75],
    ["AYR-1L", "Ayran 1 L", "İçecek", "Çiftlik", "ADET", 18, 32.9, 1, 50, 30, "L2612D", 9],
    ["VIT-C-30", "C Vitamini 30 Tablet", "Takviye", "Sağlıkla", "KUTU", 65, 129.9, 10, 20, 48, "VC2611", 400],
    ["MASKE-50", "Cerrahi Maske 50'li", "Medikal Sarf", "Koru", "KOLI", 90, 159.9, 10, 10, 0],
    ["PEC-100", "Peçete 100'lü", "Sarf", "Koru", "PAKET", 30, 54.9, 20, 30, 120],
  ],
};
const PRESET_CATALOG = {
  general: "fmcg", wholesale: "fmcg", warehouse_3pl: "fmcg", retail: "apparel", ecommerce: "apparel",
  manufacturing: "materials", service_parts: "parts", food_pharma: "food",
};

const SUPPLIERS = [
  ["TED-001", "Anadolu Tedarik A.Ş.", "1234567890", "Kadıköy", 30],
  ["TED-002", "Ege Dağıtım Ltd. Şti.", "2345678901", "Bornova", 45],
];
const CUSTOMERS = [
  ["MUS-001", "Marmara Market Zinciri", "3456789012", "Ataşehir", 30, 250000],
  ["MUS-002", "Kuzey Ticaret Ltd. Şti.", "4567890123", "Çankaya", 15, 100000],
  ["MUS-003", "Ayşe Yılmaz", null, null, 0, 0],
];

// ---------------------------------------------------------------------------
async function call(path, { token, ...init } = {}) {
  const res = await fetch(`${URL}${path}`, {
    ...init,
    headers: { apikey: KEY, Authorization: `Bearer ${token ?? KEY}`, "Content-Type": "application/json", Prefer: "return=representation" },
  });
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(`${path}: ${res.status} ${body?.code ?? ""} ${body?.message ?? text}`);
  return body;
}
const rpc = (token, fn, args) => call(`/rest/v1/rpc/${fn}`, { token, method: "POST", body: JSON.stringify(args) });
const get = (token, q) => call(`/rest/v1/${q}`, { token });

function assertImport(label, r) {
  if (!r.ok) throw new Error(`${label} import failed: ${JSON.stringify(r.errors.slice(0, 5))}`);
  console.log(`  ✓ ${label}: ${r.created} new${r.documents ? `, ${r.documents} documents` : ""}`);
}

async function main() {
  const preset = process.argv[2] ?? "general";
  if (!PRESETS.includes(preset)) throw new Error(`Unknown preset "${preset}". Use one of: ${PRESETS.join(", ")}`);
  if (!URL || !KEY || !EMAIL || !PASSWORD) throw new Error("Missing Supabase URL/key or SEED_EMAIL/SEED_PASSWORD in .env.local");

  const auth = await call("/auth/v1/token?grant_type=password", { method: "POST", body: JSON.stringify({ email: EMAIL, password: PASSWORD }) });
  const token = auth.access_token;
  const suffix = Date.now().toString(36).slice(-5);
  const name = process.argv[3] ?? `Demo ${LABELS[preset]} ${suffix}`;
  const slug = `demo-${preset.replace("_", "-")}-${suffix}`;

  console.log(`Creating ${name} (${slug})…`);
  const org = await rpc(token, "create_organization", { p_name: name, p_slug: slug, p_industry: preset, p_currency: "TRY" });
  const orgId = org.id;

  const catalog = CATALOGS[PRESET_CATALOG[preset]];
  const usesKutu = catalog.some((p) => p[4] === "KUTU");
  if (usesKutu) {
    await call("/rest/v1/uoms", { token, method: "POST", body: JSON.stringify({ org_id: orgId, code: "KUTU", name: "Kutu", kind: "count", decimals: 0 }) });
  }
  const lotItems = preset === "food_pharma";

  assertImport("products", await rpc(token, "import_products", {
    p_org: orgId, p_dry_run: false,
    p_rows: catalog.map(([sku, pname, category, brand, uom, cost, sale, vat, reorder, , kindOrLot]) => ({
      sku, name: pname, category, brand: brand || null, uom, cost_price: cost, sale_price: sale, tax_rate: vat,
      reorder_point: reorder, reorder_qty: reorder * 2,
      type: kindOrLot === "service" ? "service" : "stocked",
      tracking: lotItems && typeof kindOrLot === "string" && kindOrLot !== "service" ? "lot" : "none",
      track_expiry: lotItems && typeof kindOrLot === "string",
    })),
  }));

  assertImport("partners", await rpc(token, "import_partners", {
    p_org: orgId, p_dry_run: false,
    p_rows: [
      ...SUPPLIERS.map(([code, pname, tax, office, terms]) => ({ code, name: pname, kind: "company", is_supplier: true, is_customer: false, tax_no: tax, tax_office: office, payment_terms_days: terms, currency: "TRY" })),
      ...CUSTOMERS.map(([code, pname, tax, office, terms, limit]) => ({ code, name: pname, kind: tax ? "company" : "person", is_supplier: false, is_customer: true, tax_no: tax, tax_office: office, payment_terms_days: terms, credit_limit: limit, currency: "TRY" })),
    ],
  }));

  const [wh] = await get(token, `warehouses?org_id=eq.${orgId}&select=id,code&order=created_at&limit=1`);
  const [loc] = await get(token, `locations?warehouse_id=eq.${wh.id}&is_default=eq.true&select=id`);
  const today = new Date();
  const opening = catalog.filter((p) => p[9] > 0).map(([sku, , , , , cost, , , , qty, lot, days]) => ({
    sku, warehouse: wh.code, qty, unit_cost: cost,
    ...(lotItems && typeof lot === "string" ? { lot_no: lot, expiry_date: new Date(today.getTime() + days * 86_400_000).toISOString().slice(0, 10) } : {}),
  }));
  assertImport("opening stock", await rpc(token, "import_opening_stock", { p_org: orgId, p_rows: opening, p_dry_run: false }));

  // Commerce flow on untracked items so it works for every preset.
  const variants = await get(token, `product_variants?org_id=eq.${orgId}&select=id,sku,cost_price,sale_price,product:products!inner(tracking,type)&order=sku`);
  const plain = variants.filter((v) => v.product.tracking === "none" && v.product.type === "stocked");
  const partners = await get(token, `partners?org_id=eq.${orgId}&select=id,code`);
  const pid = (code) => partners.find((p) => p.code === code).id;

  if (plain.length >= 2) {
    const poId = await rpc(token, "po_save", { p: {
      org_id: orgId, supplier_id: pid("TED-001"), warehouse_id: wh.id,
      lines: plain.slice(0, 3).map((v) => ({ variant_id: v.id, qty: 50, unit_price: Number(v.cost_price), tax_rate: 20 })),
    } });
    await rpc(token, "po_set_status", { p_po_id: poId, p_action: "order" });
    const poLines = await get(token, `purchase_order_lines?po_id=eq.${poId}&select=id&order=line_no`);
    await rpc(token, "po_receive", { p: { po_id: poId, lines: poLines.slice(0, 2).map((l) => ({ po_line_id: l.id, qty: 50, location_id: loc.id })) } });
    console.log("  ✓ purchase order ordered and partly received");

    for (const [code, qtys, ship] of [["MUS-001", [12, 8], true], ["MUS-002", [5, 3], false]]) {
      const soId = await rpc(token, "so_save", { p: {
        org_id: orgId, customer_id: pid(code), warehouse_id: wh.id,
        lines: plain.slice(0, 2).map((v, i) => ({ variant_id: v.id, qty: qtys[i], unit_price: Number(v.sale_price), tax_rate: 20 })),
      } });
      await rpc(token, "so_confirm", { p_so_id: soId });
      if (!ship) continue;
      const soLines = await get(token, `sales_order_lines?so_id=eq.${soId}&select=id,qty&order=line_no`);
      await rpc(token, "so_ship", { p: { so_id: soId, lines: soLines.map((l) => ({ so_line_id: l.id, qty: Number(l.qty), location_id: loc.id })) } });
      const invId = await rpc(token, "invoice_from_order", { p_type: "sales", p_order_id: soId });
      await rpc(token, "invoice_set_status", { p_invoice_id: invId, p_action: "issue" });
      const [inv] = await get(token, `invoices?id=eq.${invId}&select=total`);
      await rpc(token, "payment_record", { p: { invoice_id: invId, amount: Math.round(Number(inv.total) * 40) / 100, method: "bank" } });
    }
    console.log("  ✓ sales: one shipped + invoiced + part-paid, one confirmed (reserved)");
  }

  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  console.log(`Done → ${site}/${slug}`);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
