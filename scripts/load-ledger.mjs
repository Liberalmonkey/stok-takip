#!/usr/bin/env node
/**
 * Ledger load test against the cloud project: many concurrent stock issues on ONE stock row.
 * Checks that the row lock serializes them: no negative stock, exactly the affordable number
 * succeed, the rest fail with ST001, and Σ movements equals the projection.
 *
 *   pnpm test:load            # 60 concurrent issues
 *   pnpm test:load 120        # custom concurrency
 *
 * Uses E2E_TEST_* from .env.local; creates and deletes a throwaway organization.
 */
import { existsSync } from "node:fs";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const SECRET = process.env.SUPABASE_SECRET_KEY;
const N = Number(process.argv[2] ?? 60);
const STOCK = 1000;
const QTY = 25; // STOCK / QTY = 40 issues can succeed

async function call(path, { token, service, ...init } = {}) {
  const auth = service ? SECRET : (token ?? KEY);
  const res = await fetch(`${URL}${path}`, {
    ...init,
    headers: { apikey: service ? SECRET : KEY, Authorization: `Bearer ${auth}`, "Content-Type": "application/json", Prefer: "return=representation" },
  });
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  return { ok: res.ok, status: res.status, body };
}
const must = async (p) => {
  const r = await p;
  if (!r.ok) throw new Error(`${r.status} ${JSON.stringify(r.body)}`);
  return r.body;
};
const rpc = (token, fn, args) => call(`/rest/v1/rpc/${fn}`, { token, method: "POST", body: JSON.stringify(args) });
const pct = (arr, p) => arr[Math.min(arr.length - 1, Math.floor((p / 100) * arr.length))];

async function main() {
  const { access_token: token } = await must(call("/auth/v1/token?grant_type=password", {
    method: "POST", body: JSON.stringify({ email: process.env.E2E_TEST_EMAIL, password: process.env.E2E_TEST_PASSWORD }),
  }));
  const suffix = Date.now().toString(36);
  const org = await must(rpc(token, "create_organization", { p_name: `Load ${suffix}`, p_slug: `load-${suffix}`, p_industry: "general", p_currency: "TRY" }));
  const orgId = org.id;
  try {
    await must(rpc(token, "import_products", { p_org: orgId, p_dry_run: false, p_rows: [{ sku: "LOAD-1", name: "Load item", cost_price: 10 }] }));
    const [wh] = await must(call(`/rest/v1/warehouses?org_id=eq.${orgId}&select=id,code`, { token }));
    await must(rpc(token, "import_opening_stock", { p_org: orgId, p_dry_run: false, p_rows: [{ sku: "LOAD-1", warehouse: wh.code, qty: STOCK }] }));
    const [variant] = await must(call(`/rest/v1/product_variants?org_id=eq.${orgId}&select=id`, { token }));
    const [loc] = await must(call(`/rest/v1/locations?warehouse_id=eq.${wh.id}&is_default=eq.true&select=id`, { token }));

    console.log(`Firing ${N} concurrent issues of ${QTY} against ${STOCK} on hand…`);
    const started = performance.now();
    const results = await Promise.all(Array.from({ length: N }, async () => {
      const t0 = performance.now();
      const r = await rpc(token, "stock_post_document", { p: {
        org_id: orgId, warehouse_id: wh.id, kind: "issue",
        lines: [{ variant_id: variant.id, location_id: loc.id, qty: QTY }],
      } });
      return { ok: r.ok, code: r.body?.code, ms: performance.now() - t0 };
    }));
    const wall = performance.now() - started;

    const ok = results.filter((r) => r.ok).length;
    const st001 = results.filter((r) => r.code === "ST001").length;
    const other = results.filter((r) => !r.ok && r.code !== "ST001");
    const lat = results.map((r) => r.ms).sort((a, b) => a - b);
    const [level] = await must(call(`/rest/v1/stock_levels?variant_id=eq.${variant.id}&select=on_hand`, { token }));
    const moves = await must(call(`/rest/v1/stock_movements?variant_id=eq.${variant.id}&select=qty`, { token }));
    const sum = moves.reduce((s, m) => s + Number(m.qty), 0);

    const expectOk = Math.min(N, STOCK / QTY);
    console.log(`succeeded=${ok} (expected ${expectOk})  ST001=${st001}  other errors=${other.length}`);
    console.log(`on_hand=${level.on_hand}  Σmovements=${sum}  movements=${moves.length}`);
    console.log(`latency p50=${pct(lat, 50).toFixed(0)}ms p95=${pct(lat, 95).toFixed(0)}ms max=${lat.at(-1).toFixed(0)}ms  wall=${wall.toFixed(0)}ms  throughput=${((N / wall) * 1000).toFixed(1)}/s`);
    if (other.length) console.log("other errors:", [...new Set(other.map((o) => o.code))]);

    const pass = ok === expectOk && Number(level.on_hand) === STOCK - expectOk * QTY && sum === Number(level.on_hand) && Number(level.on_hand) >= 0 && other.length === 0;
    console.log(pass ? "PASS" : "FAIL");
    process.exitCode = pass ? 0 : 1;
  } finally {
    await call(`/rest/v1/organizations?id=eq.${orgId}`, { service: true, method: "DELETE" });
  }
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
