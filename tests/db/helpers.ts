import { existsSync } from "node:fs";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const SERVICE = process.env.SUPABASE_SECRET_KEY!;

export type Res<T = unknown> = { status: number; data: T; error?: { code?: string; message?: string } };

async function call<T>(path: string, init: RequestInit & { token?: string; service?: boolean }): Promise<Res<T>> {
  const headers: Record<string, string> = {
    apikey: init.service ? SERVICE : ANON,
    "Content-Type": "application/json",
    Prefer: "return=representation",
  };
  if (init.token) headers.Authorization = `Bearer ${init.token}`;
  if (init.service) headers.Authorization = `Bearer ${SERVICE}`;
  const res = await fetch(`${URL}${path}`, { ...init, headers: { ...headers, ...(init.headers as object) } });
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  return res.ok ? { status: res.status, data: body } : { status: res.status, data: body, error: body };
}

export async function signIn(): Promise<string> {
  const res = await call<{ access_token: string }>("/auth/v1/token?grant_type=password", {
    method: "POST",
    body: JSON.stringify({ email: process.env.E2E_TEST_EMAIL, password: process.env.E2E_TEST_PASSWORD }),
  });
  if (!res.data?.access_token) throw new Error(`sign-in failed: ${res.status}`);
  return res.data.access_token;
}

export const rpc = <T>(token: string, fn: string, args: object) =>
  call<T>(`/rest/v1/rpc/${fn}`, { method: "POST", token, body: JSON.stringify(args) });

export const select = <T>(token: string, query: string) => call<T>(`/rest/v1/${query}`, { method: "GET", token });

export const insert = <T>(token: string, table: string, row: object) =>
  call<T>(`/rest/v1/${table}`, { method: "POST", token, body: JSON.stringify(row) });

export const patch = <T>(token: string, query: string, values: object) =>
  call<T>(`/rest/v1/${query}`, { method: "PATCH", token, body: JSON.stringify(values) });

export const del = (token: string, query: string) => call(`/rest/v1/${query}`, { method: "DELETE", token });

export const serviceDelete = (query: string) => call(`/rest/v1/${query}`, { method: "DELETE", service: true });

/** Creates a throwaway org (general preset) and returns ids used by DB tests. Delete with serviceDelete. */
export async function setupOrg(token: string, prefix: string) {
  const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const org = await rpc<{ id: string }>(token, "create_organization", {
    p_name: `${prefix} ${suffix}`, p_slug: `${prefix}-${suffix}`, p_industry: "general", p_currency: "TRY",
  });
  if (org.error) throw new Error(JSON.stringify(org.error));
  const orgId = org.data.id;
  const wh = await select<{ id: string }[]>(token, `warehouses?org_id=eq.${orgId}&select=id`);
  const warehouseId = wh.data[0].id;
  const loc = await select<{ id: string }[]>(token, `locations?warehouse_id=eq.${warehouseId}&is_default=eq.true&select=id`);
  const uom = await select<{ id: string }[]>(token, `uoms?org_id=eq.${orgId}&code=eq.ADET&select=id`);
  const uomId = uom.data[0].id;

  async function variant(sku: string, extra: object = {}, variantExtra: object = {}) {
    const res = await rpc<string>(token, "save_product", {
      p: {
        org_id: orgId, name: `Test ${sku}`, type: "stocked", base_uom_id: uomId, tracking: "none",
        track_expiry: false, is_active: true, variants: [{ sku, cost_price: 0, sale_price: 0, ...variantExtra }], ...extra,
      },
    });
    if (res.error) throw new Error(JSON.stringify(res.error));
    const v = await select<{ id: string }[]>(token, `product_variants?product_id=eq.${res.data}&select=id`);
    return v.data[0].id;
  }

  return { orgId, warehouseId, locationId: loc.data[0].id, uomId, suffix, variant };
}
