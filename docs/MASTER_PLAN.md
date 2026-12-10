# Phase 1 Master Plan — Stok Takip & İşletme Yönetim Sistemi

## Context
Empty folder `C:\Users\fatih\Desktop\stok-takip`. Goal: multi-tenant, multi-industry inventory + business ops SaaS on Next.js (Vercel) + Supabase, Net2Lead brand theme, Turkish UI (i18n-ready). Phase 1 = research + plan only. On approval of this plan, I write it verbatim into `docs/MASTER_PLAN.md` + create `CLAUDE.md`, then run Phase 2 (scaffold) and stop again for approval.

---

## 1. Research findings → architectural takeaways
| Source | Pattern | Adopt |
|---|---|---|
| InvenTree | Part → StockItem with location tree, lot/serial on stock item, stock history entries | Location tree (`parent_id` + materialized `path`), lot/serial as first-class rows |
| Odoo Inventory | Double-entry moves (source loc → dest loc), virtual locations (Supplier, Customer, Scrap, Adjustment), quants = projection | Immutable ledger + `stock_levels` projection; reason codes instead of virtual locations (simpler UI) |
| ERPNext | Stock Ledger Entry immutable, cancel = reversal entry; Bin = cached qty; valuation per warehouse (FIFO / Moving Avg); naming series | Reversal-only corrections, `document_sequences` (PO-2026-00001), valuation per org setting |
| Next.js + Supabase SaaS (makerkit / supabase starters) | `organizations` + `memberships`, RLS via SECURITY DEFINER helper fns, `@supabase/ssr` cookies | Same tenancy model; helpers in `private` schema; `(select fn())` wrap for RLS perf |
| General ERP | Feature flags per tenant, JSONB custom fields with typed definitions | Industry presets → flags; `custom_field_definitions` + `custom jsonb` |

Key decisions:
- **Ledger is the only source of truth.** `stock_levels` is a projection written only by SECURITY DEFINER RPCs. No client write grants.
- **Concurrency:** RPC upserts level row then `SELECT … FOR UPDATE`; multi-line docs lock rows in sorted key order (deadlock-safe); `idempotency_key` unique on movements (double-submit safe).
- **Quantities** in base UoM, `numeric(18,4)`; money `numeric(18,4)` + `currency char(3)`.
- **Unified partners** table (`is_supplier`, `is_customer`) — Odoo style, one form for both.
- **Valuation:** Weighted Average default (simple, Turkish SME norm); FIFO via `cost_layers` when org setting = `fifo`.

## 2. Multi-industry matrix & preset strategy
Flags live in `organizations.settings.features` (jsonb). Preset = initial flag set; user can toggle anytime in Settings → Modules. UI hides nav items/fields/columns by flag.

| Feature flag | Retail | Wholesale | E-com | Mfg/BOM | 3PL | Service/Parts | Food/Pharma |
|---|---|---|---|---|---|---|---|
| variants | ✓ | ✓ | ✓ | – | – | – | – |
| multi_warehouse | ○ | ✓ | ✓ | ✓ | ✓ | ○ | ✓ |
| bins (shelf/bin locations) | – | ○ | ○ | ✓ | ✓ | ✓ | ✓ |
| lots | – | ○ | – | ✓ | ✓ | – | ✓ |
| serials | – | – | – | ○ | ○ | ✓ | – |
| expiry (FEFO) | – | – | – | – | ○ | – | ✓ |
| bom (kits/production) | – | – | ○ | ✓ | – | – | ○ |
| purchasing / sales | ✓ | ✓ | ✓ | ✓ | – | ✓ | ✓ |
| returns_rma | ✓ | ✓ | ✓ | – | ✓ | ✓ | ✓ |
| invoicing | ✓ | ✓ | ✓ | ✓ | ○ | ✓ | ✓ |
| price_lists | – | ✓ | ○ | – | – | ○ | ○ |
| client_owned_stock (3PL owner) | – | – | – | – | ✓ | – | – |
(✓ on, ○ optional/off by default, – off)

## 3. Database schema (Postgres / Supabase)
Conventions: every tenant table has `org_id uuid not null` (+ index), `id uuid default gen_random_uuid()`, `created_at/updated_at timestamptz`, `created_by uuid`, soft delete `archived_at` for master data. Enums as Postgres `enum` types. Migrations: `supabase/migrations/YYYYMMDDHHMMSS_<name>.sql`.

### 3.1 Tenancy & access
- `profiles` (id = auth.users.id, full_name, avatar_path, locale)
- `organizations` (name, slug, base_currency, locale, timezone, industry_preset, settings jsonb {features, valuation_method, allow_negative_stock, ...})
- `branches` (org_id, name, code, address jsonb)
- `memberships` (org_id, user_id, role enum `owner|admin|manager|warehouse|sales|viewer`, branch_ids uuid[] null = all, status) unique(org_id,user_id)
- `invitations` (org_id, email, role, token_hash, expires_at)
- `custom_field_definitions` (org_id, entity enum, key, label jsonb{tr,en}, type enum text|number|date|bool|select|multiselect, options jsonb, required, sort)
- `document_sequences` (org_id, doc_type, prefix, next_value) + fn `next_document_number(org, type)`
- `saved_views` (org_id, user_id, table_key, name, state jsonb, is_shared)
- `audit_logs` (org_id, actor_id, table_name, record_id, action, old jsonb, new jsonb, at) — generic trigger, append-only
- `notifications` (org_id, user_id null=all, type, payload jsonb, read_at)

### 3.2 Catalog
- `categories` (tree: parent_id, path text), `brands`
- `uoms` (org_id, code, name, kind count|weight|volume|length) + `uom_conversions` (variant_id null=global, from_uom, to_uom, factor)
- `products` (template: name, description, type enum stocked|consumable|service|kit, category_id, brand_id, base_uom_id, tracking enum none|lot|serial, track_expiry bool, tax_rate_id, attributes jsonb, custom jsonb, is_active)
- `product_variants` (product_id, sku unique(org,sku), name, option_values jsonb {Renk:Kırmızı}, cost_price, sale_price, reorder_point, reorder_qty, min/max, weight, dims jsonb, custom jsonb)
- `product_barcodes` (variant_id, barcode unique(org,barcode), uom_id, pack_qty, symbology)
- `product_media` (product_id, variant_id, storage_path, sort)
- `boms` (variant_id, version, is_active) + `bom_lines` (component_variant_id, qty, uom_id, scrap_pct)
- `tax_rates` (org_id, name, rate) — KDV %1/10/20 seeded

### 3.3 Inventory core
- `warehouses` (org_id, branch_id, code, name, type, address, is_active)
- `locations` (warehouse_id, parent_id, code, path, type zone|aisle|rack|shelf|bin, is_pickable) — default root location per warehouse
- `lots` (variant_id, lot_no unique(org,variant,lot_no), mfg_date, expiry_date)
- `serials` (variant_id, serial_no unique(org,variant,serial_no), status in_stock|shipped|returned|scrapped, location_id)
- **`stock_movements`** (immutable): org_id, movement_type enum `opening|receipt|issue|transfer_out|transfer_in|adjustment|count|return_in|return_out|production_consume|production_output|reversal`, variant_id, warehouse_id, location_id, lot_id, serial_id, qty numeric signed (base UoM), unit_cost, total_cost, currency, source_doc_type, source_doc_id, source_line_id, reason_code, note, reverses_movement_id, idempotency_key unique, performed_by, performed_at.  Trigger `prevent_ledger_mutation` blocks UPDATE/DELETE; no update/delete grants.
- **`stock_levels`** (projection) PK (org_id, variant_id, location_id, lot_id nullable→coalesce sentinel): warehouse_id, on_hand, reserved, available (generated), avg_cost, last_movement_at, version
- `cost_layers` (FIFO: variant_id, warehouse_id, receipt_movement_id, original_qty, remaining_qty, unit_cost)
- `stock_reservations` (sales_order_line_id, variant_id, warehouse_id, qty, status)
- `stock_transfers` + `stock_transfer_lines` (status draft|in_transit|received|cancelled)
- `stock_adjustments` + lines (reason_code: damage|loss|found|correction|expired)
- `stock_counts` + `stock_count_lines` (scope filter, snapshot_qty, counted_qty, variance, status draft|counting|review|posted)
- `reorder_alerts` (variant_id, warehouse_id, level, triggered_at, resolved_at) — raised by trigger on stock_levels after update when available ≤ reorder_point

### 3.4 Partners, purchasing, sales, finance
- `partners` (org_id, kind company|person, name, tax_no, tax_office, is_supplier, is_customer, currency, payment_terms_days, credit_limit, custom jsonb) + `partner_contacts`, `partner_addresses`
- `purchase_orders` (number, supplier_id, warehouse_id, status draft|sent|partial|received|closed|cancelled, currency, totals, expected_at) + `purchase_order_lines` (variant, qty, uom, unit_price, tax_rate, received_qty)
- `goods_receipts` + lines (po_line_id, qty, lot/serial/expiry, location_id) → posting creates `receipt` movements
- `sales_orders` (number, customer_id, warehouse_id, status draft|confirmed|partial|shipped|closed|cancelled, totals) + lines (reserved_qty, shipped_qty)
- `shipments` + lines → posting creates `issue` movements (FEFO lot suggestion when expiry flag)
- `returns` (direction customer|supplier, rma_no, source doc) + lines (disposition restock|scrap|repair)
- `invoices` (type sales|purchase, number, partner_id, source_doc, status draft|issued|partially_paid|paid|void, due_date, totals) + lines
- `payments` (invoice_id, partner_id, amount, method cash|bank|card|other, paid_at, reference)

### 3.5 Atomic RPCs (all `security definer`, `set search_path = ''`, explicit permission check, single transaction)
| RPC | Effect |
|---|---|
| `private.apply_movement(...)` | internal: lock/upsert level row, negative-stock check, update avg_cost / FIFO layers, insert ledger row |
| `public.stock_receive(p jsonb)` | receipt lines (lot/serial/expiry aware) |
| `public.stock_issue(p jsonb)` | issue lines, FIFO cost consumption |
| `public.stock_transfer_dispatch / _receive(id)` | transfer_out at source, transfer_in at destination (in-transit support) |
| `public.stock_adjust(p jsonb)` | quick adjust (set-to or delta) with reason |
| `public.stock_count_post(id)` | variances → `count` movements |
| `public.movement_reverse(id, reason)` | reversal entry, never edit |
| `public.po_receive(receipt_id)`, `public.so_confirm(id)` (reserve), `public.so_ship(shipment_id)`, `public.return_post(id)`, `public.bom_produce(...)` | document posting |
| `public.next_document_number(type)` | gapless-ish per org sequence (row lock) |
Plus read RPCs/views: `v_stock_on_hand`, `v_stock_valuation`, `v_dead_stock(days)`, `v_turnover(period)`, `v_low_stock`, `dashboard_kpis(org, range)`.

### 3.6 RLS
- Helpers in `private` schema (not exposed by PostgREST): `private.org_role(org_id) returns role` (STABLE, SECURITY DEFINER, reads memberships), `private.has_perm(org_id, perm text)`, `private.can_branch(org_id, branch_id)`.
- Policy pattern: `using (org_id in (select private.user_org_ids()))` for SELECT; write policies check `private.has_perm(org_id,'catalog.write')` etc. Always wrapped in `(select …)` for initPlan caching.
- Ledger/levels/cost_layers: SELECT only; writes only via RPC.
- Permission map (code, single source): owner/admin all; manager all except billing/org delete; warehouse: stock.*, receipts, shipments, counts, catalog.read; sales: partners, sales_orders, invoices(sales), stock.read; viewer: *.read.
- Branch scoping: warehouses/documents with `branch_id` additionally require `private.can_branch`.
- Storage: buckets `product-media` (private, signed URLs), `attachments` (private); object path `{org_id}/...`; policies check `(storage.foldername(name))[1]::uuid` membership.
- Realtime: publication on `stock_levels`, `reorder_alerts`, `notifications` (RLS-enforced, filter `org_id=eq.X`).
- Pgtap tests for every policy + ledger invariants (Σ movements = level).

### 3.7 Indexes (key)
`(org_id)` everywhere; `stock_movements (org_id, variant_id, performed_at desc)`, `(source_doc_type, source_doc_id)`; `stock_levels (org_id, warehouse_id)`, partial `where available <= 0`; `product_variants (org_id, sku)`, trigram GIN on `products.name` and `product_variants.sku` (pg_trgm) for fast search; `product_barcodes (org_id, barcode)`; `lots (org_id, expiry_date)`.

## 4. Design system (from live net2lead.com CSS)
Fonts: headings **Outfit** (500), body **Plus Jakarta Sans** (via `next/font/google`). Shape: pill buttons (`9999px`), cards `16px` radius, soft large shadows. Tokens kept as RGB triplets (same as Net2Lead) → mapped to shadcn variables.

| Token | Light | Dark |
|---|---|---|
| background (neutral-900) | `#F9FAF8` | `#0C0E12` |
| surface/card (neutral-850) | `#FFFFFF` | `#111419` |
| muted (neutral-800) | `#F1F3F1` | `#161A20` |
| border (neutral-700) | `#E6E9E7` | `#1E232A` |
| foreground (ink) | `#0F172A` | `#ECEEEB` |
| muted-foreground (ink-muted) | `#475569` | `#A3ABA7` |
| subtle (ink-subtle) | `#5B6B80` | `#6E7773` |
| primary (accent teal) | `#0E7C66` | `#3FB89A` |
| secondary/CTA (coral) | `#FF6F59` (text `#0C0E12`) | `#FF6F59` |
| secondary-dark | `#B23A28` | — |
| success / warning / danger / info | `#0E7C66` / `#D97706` / `#DC2626` / `#2563EB` (dark: lighter 400 shades) |

App adaptation: data-dense UI → base font 14px, table row 36px (compact 32px toggle), radius `10px` for inputs/cards in app (16px for marketing-style panels), pill only for primary CTAs and status badges. Spacing 4px grid. Focus ring = primary. Dark mode via `next-themes` `class` strategy.

## 5. UX information architecture
Sidebar (collapsible, flag-aware), top bar: org/branch switcher, global search (Ctrl+K), scan button, notifications, theme toggle, user menu.
- **Panel** (Dashboard)
- **Katalog:** Ürünler, Kategoriler, Markalar, Birimler, Reçeteler (BOM)
- **Stok:** Stok Durumu, Hareketler, Transferler, Sayımlar, Düzeltmeler, Uyarılar, Lot/Seri
- **Satın Alma:** Tedarikçiler, Siparişler, Mal Kabul
- **Satış:** Müşteriler, Siparişler, Sevkiyatlar, İadeler
- **Finans:** Faturalar, Ödemeler
- **Raporlar:** Değerleme, Devir Hızı, Ölü Stok, Kâr Marjı, Hareket Dökümü
- **Ayarlar:** Organizasyon, Şubeler & Depolar & Lokasyonlar, Kullanıcılar & Roller, Modüller (preset/flags), Özel Alanlar, Numara Serileri, İçe/Dışa Aktar, Denetim Kaydı

Ergonomic flows:
- **Command palette (cmdk):** navigate, create (yeni ürün/PO/SO), search SKU/barcode/partner/doc no, run actions ("stok düzelt").
- **Shortcuts:** `g p` ürünler, `g s` stok, `n` yeni, `/` tablo araması, `?` kısayol listesi.
- **Scan mode:** USB/Bluetooth HID scanner = keystroke burst + Enter, captured by global listener (timing heuristic); camera scan on mobile via `BarcodeDetector` with `@zxing/browser` fallback. Scan → open variant or add line to active doc.
- **Quick Adjust modal:** from any stock row: +/−/set, reason, lot; Enter submits; optimistic UI + Realtime reconcile.
- **Data tables:** TanStack Table, server-side pagination/sort/filter via URL search params (shareable), column visibility, density, saved views, bulk actions, inline edit for price/reorder point, CSV/XLSX export.
- **Responsive:** desktop = sidebar + dense tables; tablet/mobile = bottom nav for warehouse tasks (Scan, Receive, Count, Transfer), large touch targets (44px), card lists instead of tables.

## 6. Code architecture
```
src/
  app/(auth)/…  app/(app)/[orgSlug]/…   # org in URL → shareable links
  components/ui (shadcn) | components/shell | components/data-table
  features/<domain>/{actions.ts, queries.ts, schemas.ts, components/}
  lib/supabase/{server.ts, client.ts, middleware.ts, admin.ts}
  lib/auth/permissions.ts   # mirrors SQL permission map
  i18n/ (next-intl) messages/{tr,en}.json
  types/database.ts (supabase gen types)
supabase/{migrations/, seed.sql, tests/ (pgTAP)}
docs/MASTER_PLAN.md  CLAUDE.md
```
Stack: Next.js latest stable (App Router, RSC, Server Actions), TS strict, Tailwind v4, shadcn/ui, TanStack Table + Query (client caches only where needed), Zod, RHF, next-intl (tr default, no URL prefix, cookie-based), next-themes, cmdk, sonner, recharts, papaparse + SheetJS (import/export), `@supabase/ssr`. pnpm. Tests: Vitest (unit), pgTAP (DB/RLS), Playwright (e2e).
Mutations: Server Action → Zod validate → Supabase RPC (user JWT, RLS on) → `revalidatePath`/tag. Service role key only in server-only admin module (invites, seeds).

## 7. Roadmap
| Phase | Deliverables | Verify |
|---|---|---|
| 2 Scaffold | Next app, theme tokens, fonts, shell (sidebar/topbar/palette stub), next-intl, auth (email+magic link), org create/switch, memberships/RBAC migrations + RLS, invitations | `pnpm build`, `tsc --noEmit`, lint, `supabase db push` to cloud project, login → create org → shell |
| 3 Catalog | categories, brands, UoM, products/variants, barcodes (generate EAN-13/Code128/QR labels, scan input), media upload, custom fields, warehouses/locations | CRUD e2e, RLS tests cross-org |
| 4 Ledger | movements RPCs, stock levels, transfer, adjust, counts, lots/serials/expiry, valuation WAC/FIFO, reorder alerts + Realtime | concurrency test (parallel issue on same row → no negative), Σ invariant tests |
| 5 Commerce | partners, PO→receipt, SO→reserve→ship, returns, invoices/payments, doc numbering, PDF print | full flow e2e |
| 6 Insights & governance | dashboard KPIs, reports, CSV/XLSX import (validate+preview+job) & export, audit log UI, presets UI, saved views | report numbers vs SQL fixtures |
| 7 Hardening | Supabase advisors (security/perf), RLS audit, index tuning, seed demo data per preset, Vercel + Supabase prod guide, env docs | advisors clean, Lighthouse, load test on ledger RPC |

## 8. Process notes
- After approval: run `skill-router` (global rule) to install only relevant skills (Next.js/Supabase/shadcn/testing); write `CLAUDE.md` (stack, conventions, token rules, phase status) and `docs/MASTER_PLAN.md` (this content).
- DB: Supabase cloud project only, no Docker (user decision 2026-12-10). Local use = Next.js on the user's machine against the cloud project; see `docs/SETUP.md`.
- Every phase ends: build + typecheck + migrations + tests, status update in `CLAUDE.md`, stop for approval.
