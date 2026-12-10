-- Phase 5: partners, purchasing (PO → goods receipt), sales (SO → reserve → shipment),
-- returns, invoices and payments.
-- All document writes go through SECURITY DEFINER RPCs; stock effects use private.post_line,
-- so the immutable ledger stays the single source of truth.

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.partner_kind as enum ('company', 'person');
create type public.po_status as enum ('draft', 'ordered', 'partial', 'received', 'closed', 'cancelled');
create type public.so_status as enum ('draft', 'confirmed', 'partial', 'shipped', 'closed', 'cancelled');
create type public.return_direction as enum ('customer', 'supplier');
create type public.return_disposition as enum ('restock', 'scrap');
create type public.invoice_type as enum ('sales', 'purchase');
create type public.invoice_status as enum ('draft', 'issued', 'partially_paid', 'paid', 'void');
create type public.payment_method as enum ('cash', 'bank', 'card', 'other');

-- New numbering series (purchase invoices and payments); existing orgs + new orgs.
insert into public.document_sequences (org_id, doc_type, prefix)
select o.id, s.doc_type, s.prefix
from public.organizations o
cross join (values ('purchase_invoice', 'PINV'), ('payment', 'PAY')) as s (doc_type, prefix)
on conflict (org_id, doc_type) do nothing;

create or replace function private.seed_commerce_sequences()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.document_sequences (org_id, doc_type, prefix) values
    (new.id, 'purchase_invoice', 'PINV'),
    (new.id, 'payment', 'PAY')
  on conflict (org_id, doc_type) do nothing;
  return new;
end;
$$;
create trigger organizations_seed_commerce_sequences after insert on public.organizations
  for each row execute function private.seed_commerce_sequences();

-- ---------------------------------------------------------------------------
-- Partners (unified suppliers + customers)
-- ---------------------------------------------------------------------------
create table public.partners (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  code text check (code is null or char_length(code) between 1 and 32),
  kind public.partner_kind not null default 'company',
  name text not null check (char_length(name) between 1 and 200),
  is_supplier boolean not null default false,
  is_customer boolean not null default false,
  tax_no text check (tax_no is null or char_length(tax_no) <= 20),
  tax_office text check (tax_office is null or char_length(tax_office) <= 100),
  email text check (email is null or char_length(email) <= 254),
  phone text check (phone is null or char_length(phone) <= 40),
  contact_name text check (contact_name is null or char_length(contact_name) <= 120),
  address jsonb not null default '{}'::jsonb,
  currency char(3) not null default 'TRY',
  payment_terms_days integer not null default 0 check (payment_terms_days between 0 and 365),
  credit_limit numeric(18, 4) check (credit_limit is null or credit_limit >= 0),
  notes text check (notes is null or char_length(notes) <= 2000),
  custom jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  check (is_supplier or is_customer)
);
create unique index partners_org_code_key on public.partners (org_id, code) where code is not null;
create index partners_org_idx on public.partners (org_id);
create index partners_name_trgm on public.partners using gin (name extensions.gin_trgm_ops);

-- ---------------------------------------------------------------------------
-- Purchasing
-- ---------------------------------------------------------------------------
create table public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  number text not null,
  supplier_id uuid not null references public.partners (id) on delete restrict,
  warehouse_id uuid not null references public.warehouses (id) on delete restrict,
  status public.po_status not null default 'draft',
  currency char(3) not null,
  exchange_rate numeric(18, 6) not null default 1 check (exchange_rate > 0),
  order_date date not null default current_date,
  expected_date date,
  supplier_ref text check (supplier_ref is null or char_length(supplier_ref) <= 64),
  notes text check (notes is null or char_length(notes) <= 2000),
  subtotal numeric(18, 4) not null default 0,
  tax_total numeric(18, 4) not null default 0,
  total numeric(18, 4) not null default 0,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  ordered_at timestamptz,
  closed_at timestamptz,
  unique (org_id, number)
);
create index purchase_orders_org_status_idx on public.purchase_orders (org_id, status, order_date desc);
create index purchase_orders_supplier_idx on public.purchase_orders (supplier_id);

create table public.purchase_order_lines (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  po_id uuid not null references public.purchase_orders (id) on delete cascade,
  line_no integer not null,
  variant_id uuid not null references public.product_variants (id) on delete restrict,
  description text check (description is null or char_length(description) <= 500),
  qty numeric(18, 4) not null check (qty > 0),
  unit_price numeric(18, 4) not null default 0 check (unit_price >= 0),
  discount_pct numeric(6, 3) not null default 0 check (discount_pct between 0 and 100),
  tax_rate numeric(6, 3) not null default 0 check (tax_rate between 0 and 100),
  line_net numeric(18, 4) generated always as (round(qty * unit_price * (1 - discount_pct / 100), 4)) stored,
  line_tax numeric(18, 4) generated always as (round(qty * unit_price * (1 - discount_pct / 100) * tax_rate / 100, 4)) stored,
  received_qty numeric(18, 4) not null default 0,
  returned_qty numeric(18, 4) not null default 0,
  invoiced_qty numeric(18, 4) not null default 0,
  unique (po_id, line_no)
);
create index purchase_order_lines_po_idx on public.purchase_order_lines (po_id);
create index purchase_order_lines_variant_idx on public.purchase_order_lines (variant_id);

create table public.goods_receipts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  number text not null,
  po_id uuid not null references public.purchase_orders (id) on delete restrict,
  warehouse_id uuid not null references public.warehouses (id) on delete restrict,
  note text check (note is null or char_length(note) <= 500),
  idempotency_key text,
  posted_by uuid references auth.users (id) on delete set null,
  posted_at timestamptz not null default now(),
  unique (org_id, number),
  unique (org_id, idempotency_key)
);
create index goods_receipts_po_idx on public.goods_receipts (po_id);

create table public.goods_receipt_lines (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  receipt_id uuid not null references public.goods_receipts (id) on delete cascade,
  po_line_id uuid not null references public.purchase_order_lines (id) on delete restrict,
  variant_id uuid not null references public.product_variants (id) on delete restrict,
  location_id uuid not null references public.locations (id) on delete restrict,
  lot_id uuid references public.lots (id) on delete restrict,
  serial_nos text[],
  qty numeric(18, 4) not null check (qty > 0),
  unit_cost numeric(18, 6) not null,
  total_cost numeric(18, 4) not null
);
create index goods_receipt_lines_receipt_idx on public.goods_receipt_lines (receipt_id);

-- ---------------------------------------------------------------------------
-- Sales
-- ---------------------------------------------------------------------------
create table public.sales_orders (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  number text not null,
  customer_id uuid not null references public.partners (id) on delete restrict,
  warehouse_id uuid not null references public.warehouses (id) on delete restrict,
  status public.so_status not null default 'draft',
  currency char(3) not null,
  exchange_rate numeric(18, 6) not null default 1 check (exchange_rate > 0),
  order_date date not null default current_date,
  delivery_date date,
  customer_ref text check (customer_ref is null or char_length(customer_ref) <= 64),
  notes text check (notes is null or char_length(notes) <= 2000),
  subtotal numeric(18, 4) not null default 0,
  tax_total numeric(18, 4) not null default 0,
  total numeric(18, 4) not null default 0,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  confirmed_at timestamptz,
  closed_at timestamptz,
  unique (org_id, number)
);
create index sales_orders_org_status_idx on public.sales_orders (org_id, status, order_date desc);
create index sales_orders_customer_idx on public.sales_orders (customer_id);

create table public.sales_order_lines (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  so_id uuid not null references public.sales_orders (id) on delete cascade,
  line_no integer not null,
  variant_id uuid not null references public.product_variants (id) on delete restrict,
  description text check (description is null or char_length(description) <= 500),
  qty numeric(18, 4) not null check (qty > 0),
  unit_price numeric(18, 4) not null default 0 check (unit_price >= 0),
  discount_pct numeric(6, 3) not null default 0 check (discount_pct between 0 and 100),
  tax_rate numeric(6, 3) not null default 0 check (tax_rate between 0 and 100),
  line_net numeric(18, 4) generated always as (round(qty * unit_price * (1 - discount_pct / 100), 4)) stored,
  line_tax numeric(18, 4) generated always as (round(qty * unit_price * (1 - discount_pct / 100) * tax_rate / 100, 4)) stored,
  reserved_qty numeric(18, 4) not null default 0 check (reserved_qty >= 0),
  shipped_qty numeric(18, 4) not null default 0,
  returned_qty numeric(18, 4) not null default 0,
  invoiced_qty numeric(18, 4) not null default 0,
  unique (so_id, line_no)
);
create index sales_order_lines_so_idx on public.sales_order_lines (so_id);
create index sales_order_lines_variant_idx on public.sales_order_lines (variant_id);

create table public.shipments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  number text not null,
  so_id uuid not null references public.sales_orders (id) on delete restrict,
  warehouse_id uuid not null references public.warehouses (id) on delete restrict,
  carrier text check (carrier is null or char_length(carrier) <= 100),
  tracking_no text check (tracking_no is null or char_length(tracking_no) <= 100),
  note text check (note is null or char_length(note) <= 500),
  idempotency_key text,
  posted_by uuid references auth.users (id) on delete set null,
  posted_at timestamptz not null default now(),
  unique (org_id, number),
  unique (org_id, idempotency_key)
);
create index shipments_so_idx on public.shipments (so_id);

create table public.shipment_lines (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  shipment_id uuid not null references public.shipments (id) on delete cascade,
  so_line_id uuid not null references public.sales_order_lines (id) on delete restrict,
  variant_id uuid not null references public.product_variants (id) on delete restrict,
  location_id uuid not null references public.locations (id) on delete restrict,
  lot_id uuid references public.lots (id) on delete restrict,
  serial_nos text[],
  qty numeric(18, 4) not null check (qty > 0),
  total_cost numeric(18, 4) not null
);
create index shipment_lines_shipment_idx on public.shipment_lines (shipment_id);
create index shipment_lines_so_line_idx on public.shipment_lines (so_line_id);

-- ---------------------------------------------------------------------------
-- Returns (RMA)
-- ---------------------------------------------------------------------------
create table public.returns (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  number text not null,
  direction public.return_direction not null,
  partner_id uuid not null references public.partners (id) on delete restrict,
  warehouse_id uuid not null references public.warehouses (id) on delete restrict,
  so_id uuid references public.sales_orders (id) on delete restrict,
  po_id uuid references public.purchase_orders (id) on delete restrict,
  reason text check (reason is null or char_length(reason) <= 500),
  idempotency_key text,
  posted_by uuid references auth.users (id) on delete set null,
  posted_at timestamptz not null default now(),
  unique (org_id, number),
  unique (org_id, idempotency_key),
  check ((direction = 'customer' and po_id is null) or (direction = 'supplier' and so_id is null))
);
create index returns_org_idx on public.returns (org_id, posted_at desc);

create table public.return_lines (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  return_id uuid not null references public.returns (id) on delete cascade,
  line_no integer not null,
  variant_id uuid not null references public.product_variants (id) on delete restrict,
  location_id uuid not null references public.locations (id) on delete restrict,
  lot_id uuid references public.lots (id) on delete restrict,
  serial_nos text[],
  qty numeric(18, 4) not null check (qty > 0),
  disposition public.return_disposition not null default 'restock',
  so_line_id uuid references public.sales_order_lines (id) on delete restrict,
  po_line_id uuid references public.purchase_order_lines (id) on delete restrict,
  total_cost numeric(18, 4) not null default 0
);
create index return_lines_return_idx on public.return_lines (return_id);

-- ---------------------------------------------------------------------------
-- Invoices & payments
-- ---------------------------------------------------------------------------
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  type public.invoice_type not null,
  number text not null,
  partner_id uuid not null references public.partners (id) on delete restrict,
  so_id uuid references public.sales_orders (id) on delete restrict,
  po_id uuid references public.purchase_orders (id) on delete restrict,
  status public.invoice_status not null default 'draft',
  partner_ref text check (partner_ref is null or char_length(partner_ref) <= 64),
  issue_date date not null default current_date,
  due_date date,
  currency char(3) not null,
  exchange_rate numeric(18, 6) not null default 1 check (exchange_rate > 0),
  notes text check (notes is null or char_length(notes) <= 2000),
  subtotal numeric(18, 4) not null default 0,
  tax_total numeric(18, 4) not null default 0,
  total numeric(18, 4) not null default 0,
  paid_total numeric(18, 4) not null default 0,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  issued_at timestamptz,
  voided_at timestamptz,
  unique (org_id, type, number)
);
create index invoices_org_status_idx on public.invoices (org_id, type, status, issue_date desc);
create index invoices_partner_idx on public.invoices (partner_id);

create table public.invoice_lines (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  line_no integer not null,
  variant_id uuid references public.product_variants (id) on delete restrict,
  so_line_id uuid references public.sales_order_lines (id) on delete restrict,
  po_line_id uuid references public.purchase_order_lines (id) on delete restrict,
  description text not null check (char_length(description) between 1 and 500),
  qty numeric(18, 4) not null check (qty > 0),
  unit_price numeric(18, 4) not null default 0 check (unit_price >= 0),
  discount_pct numeric(6, 3) not null default 0 check (discount_pct between 0 and 100),
  tax_rate numeric(6, 3) not null default 0 check (tax_rate between 0 and 100),
  line_net numeric(18, 4) generated always as (round(qty * unit_price * (1 - discount_pct / 100), 4)) stored,
  line_tax numeric(18, 4) generated always as (round(qty * unit_price * (1 - discount_pct / 100) * tax_rate / 100, 4)) stored,
  unique (invoice_id, line_no)
);
create index invoice_lines_invoice_idx on public.invoice_lines (invoice_id);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  number text not null,
  invoice_id uuid not null references public.invoices (id) on delete restrict,
  partner_id uuid not null references public.partners (id) on delete restrict,
  amount numeric(18, 4) not null check (amount > 0),
  currency char(3) not null,
  method public.payment_method not null default 'bank',
  paid_at date not null default current_date,
  reference text check (reference is null or char_length(reference) <= 100),
  note text check (note is null or char_length(note) <= 500),
  idempotency_key text,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  unique (org_id, number),
  unique (org_id, idempotency_key)
);
create index payments_invoice_idx on public.payments (invoice_id);
create index payments_org_idx on public.payments (org_id, paid_at desc);
create trigger payments_immutable before update or delete on public.payments
  for each row execute function private.prevent_mutation();

-- ---------------------------------------------------------------------------
-- Reservations: warehouse-level projection on stock_costs (variant × warehouse)
-- ---------------------------------------------------------------------------
alter table public.stock_costs add column reserved numeric(18, 4) not null default 0 check (reserved >= 0);

create or replace function private.evaluate_reorder_for(p_org uuid, p_variant uuid, p_wh uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_point numeric;
  v_available numeric;
begin
  select reorder_point into v_point from public.product_variants where id = p_variant;
  if coalesce(v_point, 0) <= 0 then
    update public.reorder_alerts set resolved_at = now()
    where variant_id = p_variant and warehouse_id = p_wh and resolved_at is null;
    return;
  end if;

  select coalesce(sum(on_hand), 0) into v_available from public.stock_levels
  where variant_id = p_variant and warehouse_id = p_wh;
  v_available := v_available - coalesce((
    select reserved from public.stock_costs
    where org_id = p_org and variant_id = p_variant and warehouse_id = p_wh), 0);

  if v_available <= v_point then
    insert into public.reorder_alerts (org_id, variant_id, warehouse_id, available, reorder_point)
    values (p_org, p_variant, p_wh, v_available, v_point)
    on conflict (variant_id, warehouse_id) where resolved_at is null
    do update set available = excluded.available, reorder_point = excluded.reorder_point;
  else
    update public.reorder_alerts set resolved_at = now(), available = v_available
    where variant_id = p_variant and warehouse_id = p_wh and resolved_at is null;
  end if;
end;
$$;

create or replace function private.evaluate_reorder()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.evaluate_reorder_for(new.org_id, new.variant_id, new.warehouse_id);
  return new;
end;
$$;
create trigger stock_costs_reorder after update of reserved on public.stock_costs
  for each row when (old.reserved is distinct from new.reserved)
  execute function private.evaluate_reorder();

-- Adjust warehouse reservation for a variant (locks the stock_costs row; same lock order as the ledger).
-- Returns the quantity actually reserved (partial when not enough is available).
create or replace function private.reserve(p_org uuid, p_variant uuid, p_wh uuid, p_qty numeric, p_partial boolean)
returns numeric
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cost public.stock_costs;
  v_on_hand numeric;
  v_take numeric := p_qty;
begin
  insert into public.stock_costs (org_id, variant_id, warehouse_id)
  values (p_org, p_variant, p_wh)
  on conflict (org_id, variant_id, warehouse_id) do nothing;
  select * into v_cost from public.stock_costs
  where org_id = p_org and variant_id = p_variant and warehouse_id = p_wh
  for update;

  if p_qty > 0 then
    select coalesce(sum(on_hand), 0) into v_on_hand from public.stock_levels
    where variant_id = p_variant and warehouse_id = p_wh;
    v_take := least(p_qty, greatest(v_on_hand - v_cost.reserved, 0));
    if not p_partial and v_take < p_qty then
      raise exception 'Insufficient stock to reserve' using errcode = 'ST001';
    end if;
  else
    v_take := greatest(p_qty, -v_cost.reserved);
  end if;

  if v_take <> 0 then
    update public.stock_costs set reserved = reserved + v_take, updated_at = now()
    where org_id = p_org and variant_id = p_variant and warehouse_id = p_wh;
  end if;
  return v_take;
end;
$$;

-- ---------------------------------------------------------------------------
-- Shared guards & helpers
-- ---------------------------------------------------------------------------
create or replace function private.assert_perm(p_org uuid, p_perm text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_org is null or not private.has_perm(p_org, p_perm) then
    raise exception 'Forbidden' using errcode = '42501';
  end if;
end;
$$;

-- Permission + active warehouse + branch access.
create or replace function private.assert_wh_access(p_org uuid, p_warehouse uuid, p_perm text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_branch uuid;
begin
  perform private.assert_perm(p_org, p_perm);
  select branch_id into v_branch from public.warehouses
  where id = p_warehouse and org_id = p_org and archived_at is null and is_active;
  if not found then
    raise exception 'Warehouse not found' using errcode = 'P0002';
  end if;
  if not private.can_branch(p_org, v_branch) then
    raise exception 'Forbidden' using errcode = '42501';
  end if;
end;
$$;

create or replace function private.assert_partner(p_org uuid, p_partner uuid, p_role text)
returns public.partners
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v public.partners;
begin
  select * into v from public.partners where id = p_partner and org_id = p_org and archived_at is null;
  if not found or (p_role = 'supplier' and not v.is_supplier) or (p_role = 'customer' and not v.is_customer) then
    raise exception 'Partner not found' using errcode = 'P0002';
  end if;
  return v;
end;
$$;

create or replace function private.assert_sellable_variant(p_org uuid, p_variant uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.product_variants v join public.products p on p.id = v.product_id
    where v.id = p_variant and v.org_id = p_org and v.archived_at is null
  ) then
    raise exception 'Variant not found' using errcode = 'P0002';
  end if;
end;
$$;

-- Default VAT for a variant: product tax rate, else org default, else 0.
create or replace function private.variant_tax_rate(p_org uuid, p_variant uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select t.rate from public.product_variants v join public.products p on p.id = v.product_id
       join public.tax_rates t on t.id = p.tax_rate_id where v.id = p_variant),
    (select t.rate from public.tax_rates t where t.org_id = p_org and t.is_default and t.archived_at is null limit 1),
    0);
$$;

-- Stock-moving line payload validation shared by receipts / shipments / returns.
create or replace function private.line_is_stockable(p_variant uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p.type in ('stocked', 'consumable')
  from public.product_variants v join public.products p on p.id = v.product_id
  where v.id = p_variant;
$$;

-- ---------------------------------------------------------------------------
-- Purchase orders
--   po_save(p) = { id?, org_id, supplier_id, warehouse_id, currency?, exchange_rate?, order_date?,
--                  expected_date?, supplier_ref?, notes?,
--                  lines: [{ variant_id, description?, qty, unit_price?, discount_pct?, tax_rate? }] }
--   Draft only: header updated, lines replaced. Returns the PO id.
-- ---------------------------------------------------------------------------
create or replace function public.po_save(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := (p ->> 'org_id')::uuid;
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_wh uuid := (p ->> 'warehouse_id')::uuid;
  v_po public.purchase_orders;
  v_supplier public.partners;
  v_line jsonb;
  v_no int := 0;
  v_variant uuid;
begin
  perform private.assert_wh_access(v_org, v_wh, 'purchasing.write');
  v_supplier := private.assert_partner(v_org, (p ->> 'supplier_id')::uuid, 'supplier');
  if jsonb_typeof(p -> 'lines') <> 'array' or jsonb_array_length(p -> 'lines') = 0 then
    raise exception 'At least one line is required' using errcode = '22023';
  end if;

  if v_id is null then
    insert into public.purchase_orders (org_id, number, supplier_id, warehouse_id, currency, exchange_rate,
      order_date, expected_date, supplier_ref, notes, created_by)
    values (
      v_org, public.next_document_number(v_org, 'purchase_order'), v_supplier.id, v_wh,
      upper(coalesce(nullif(p ->> 'currency', ''), v_supplier.currency)),
      coalesce(nullif(p ->> 'exchange_rate', '')::numeric, 1),
      coalesce(nullif(p ->> 'order_date', '')::date, current_date),
      nullif(p ->> 'expected_date', '')::date, nullif(p ->> 'supplier_ref', ''), nullif(p ->> 'notes', ''),
      (select auth.uid()))
    returning * into v_po;
  else
    select * into v_po from public.purchase_orders where id = v_id and org_id = v_org for update;
    if not found then
      raise exception 'Purchase order not found' using errcode = 'P0002';
    end if;
    if v_po.status <> 'draft' then
      raise exception 'Only draft orders can be edited' using errcode = 'ST003';
    end if;
    update public.purchase_orders set
      supplier_id = v_supplier.id, warehouse_id = v_wh,
      currency = upper(coalesce(nullif(p ->> 'currency', ''), currency)),
      exchange_rate = coalesce(nullif(p ->> 'exchange_rate', '')::numeric, exchange_rate),
      order_date = coalesce(nullif(p ->> 'order_date', '')::date, order_date),
      expected_date = nullif(p ->> 'expected_date', '')::date,
      supplier_ref = nullif(p ->> 'supplier_ref', ''), notes = nullif(p ->> 'notes', ''),
      updated_at = now()
    where id = v_po.id;
    delete from public.purchase_order_lines where po_id = v_po.id;
  end if;

  for v_line in select * from jsonb_array_elements(p -> 'lines') loop
    v_no := v_no + 1;
    v_variant := (v_line ->> 'variant_id')::uuid;
    perform private.assert_sellable_variant(v_org, v_variant);
    insert into public.purchase_order_lines (org_id, po_id, line_no, variant_id, description, qty, unit_price, discount_pct, tax_rate)
    values (
      v_org, v_po.id, v_no, v_variant, nullif(v_line ->> 'description', ''),
      (v_line ->> 'qty')::numeric,
      coalesce(nullif(v_line ->> 'unit_price', '')::numeric,
               (select cost_price from public.product_variants where id = v_variant), 0),
      coalesce(nullif(v_line ->> 'discount_pct', '')::numeric, 0),
      coalesce(nullif(v_line ->> 'tax_rate', '')::numeric, private.variant_tax_rate(v_org, v_variant)));
  end loop;

  perform private.recalc_totals('purchase_order', v_po.id);
  return v_po.id;
end;
$$;

create or replace function private.recalc_totals(p_kind text, p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_kind = 'purchase_order' then
    update public.purchase_orders o set subtotal = s.net, tax_total = s.tax, total = s.net + s.tax, updated_at = now()
    from (select coalesce(sum(line_net), 0) net, coalesce(sum(line_tax), 0) tax
          from public.purchase_order_lines where po_id = p_id) s
    where o.id = p_id;
  elsif p_kind = 'sales_order' then
    update public.sales_orders o set subtotal = s.net, tax_total = s.tax, total = s.net + s.tax, updated_at = now()
    from (select coalesce(sum(line_net), 0) net, coalesce(sum(line_tax), 0) tax
          from public.sales_order_lines where so_id = p_id) s
    where o.id = p_id;
  else
    update public.invoices o set subtotal = s.net, tax_total = s.tax, total = s.net + s.tax, updated_at = now()
    from (select coalesce(sum(line_net), 0) net, coalesce(sum(line_tax), 0) tax
          from public.invoice_lines where invoice_id = p_id) s
    where o.id = p_id;
  end if;
end;
$$;

-- p_action: 'order' (draft → ordered), 'cancel' (draft/ordered without receipts), 'close' (partial → closed)
create or replace function public.po_set_status(p_po_id uuid, p_action text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_po public.purchase_orders;
begin
  select * into v_po from public.purchase_orders where id = p_po_id for update;
  if not found then
    raise exception 'Purchase order not found' using errcode = 'P0002';
  end if;
  perform private.assert_wh_access(v_po.org_id, v_po.warehouse_id, 'purchasing.write');

  if p_action = 'order' and v_po.status = 'draft' then
    update public.purchase_orders set status = 'ordered', ordered_at = now(), updated_at = now() where id = v_po.id;
  elsif p_action = 'cancel' and v_po.status in ('draft', 'ordered')
        and not exists (select 1 from public.goods_receipts where po_id = v_po.id) then
    update public.purchase_orders set status = 'cancelled', closed_at = now(), updated_at = now() where id = v_po.id;
  elsif p_action = 'close' and v_po.status in ('ordered', 'partial') then
    update public.purchase_orders set status = 'closed', closed_at = now(), updated_at = now() where id = v_po.id;
  else
    raise exception 'Invalid status change' using errcode = 'ST003';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Goods receipt
--   po_receive(p) = { po_id, idempotency_key?, note?,
--                     lines: [{ po_line_id, qty, location_id, lot_id?|lot_no?, expiry_date?, serial_nos? }] }
--   Cost = net unit price × exchange rate (VAT excluded). Over-receipt is rejected.
-- ---------------------------------------------------------------------------
create or replace function public.po_receive(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_po public.purchase_orders;
  v_idem text := nullif(p ->> 'idempotency_key', '');
  v_gr public.goods_receipts;
  v_line jsonb;
  v_pol public.purchase_order_lines;
  v_qty numeric;
  v_loc uuid;
  v_lot uuid;
  v_serials text[];
  v_unit numeric;
  v_total numeric;
  v_grl_id uuid;
  v_existing uuid;
  v_done int := 0;
begin
  select * into v_po from public.purchase_orders where id = (p ->> 'po_id')::uuid for update;
  if not found then
    raise exception 'Purchase order not found' using errcode = 'P0002';
  end if;
  perform private.assert_stock_access(v_po.org_id, v_po.warehouse_id);

  if v_idem is not null then
    select id into v_existing from public.goods_receipts where org_id = v_po.org_id and idempotency_key = v_idem;
    if found then return v_existing; end if;
  end if;
  if v_po.status not in ('ordered', 'partial') then
    raise exception 'Order is not open for receiving' using errcode = 'ST003';
  end if;
  if jsonb_typeof(p -> 'lines') <> 'array' or jsonb_array_length(p -> 'lines') = 0 then
    raise exception 'At least one line is required' using errcode = '22023';
  end if;

  insert into public.goods_receipts (org_id, number, po_id, warehouse_id, note, idempotency_key, posted_by)
  values (v_po.org_id, public.next_document_number(v_po.org_id, 'goods_receipt'), v_po.id, v_po.warehouse_id,
          nullif(p ->> 'note', ''), v_idem, (select auth.uid()))
  returning * into v_gr;

  -- Deterministic lock order: by variant, location.
  for v_line in
    select e from jsonb_array_elements(p -> 'lines') e
    order by (select variant_id from public.purchase_order_lines where id = (e ->> 'po_line_id')::uuid), e ->> 'location_id'
  loop
    v_qty := (v_line ->> 'qty')::numeric;
    continue when v_qty is null or v_qty = 0;
    select * into v_pol from public.purchase_order_lines
    where id = (v_line ->> 'po_line_id')::uuid and po_id = v_po.id for update;
    if not found then
      raise exception 'Order line not found' using errcode = 'P0002';
    end if;
    if v_qty < 0 or v_pol.received_qty + v_qty > v_pol.qty then
      raise exception 'Received quantity exceeds ordered quantity' using errcode = 'ST003';
    end if;
    v_done := v_done + 1;
    if not private.line_is_stockable(v_pol.variant_id) then
      -- Services / kits: mark as received without a stock movement.
      update public.purchase_order_lines set received_qty = received_qty + v_qty where id = v_pol.id;
      continue;
    end if;

    v_loc := (v_line ->> 'location_id')::uuid;
    perform private.assert_location_in_warehouse(v_loc, v_po.warehouse_id);
    v_lot := private.resolve_lot(v_po.org_id, v_pol.variant_id, v_line, true);
    v_serials := case when jsonb_typeof(v_line -> 'serial_nos') = 'array'
                      then array(select jsonb_array_elements_text(v_line -> 'serial_nos')) end;
    v_unit := round(v_pol.unit_price * (1 - v_pol.discount_pct / 100) * v_po.exchange_rate, 6);

    v_grl_id := gen_random_uuid();
    v_total := private.post_line(v_po.org_id, 'receipt', v_pol.variant_id, v_loc, v_lot, v_serials, v_qty, v_unit,
                                 'goods_receipt', v_gr.id, v_grl_id, null, v_gr.note,
                                 'gr:' || v_gr.id || ':' || v_grl_id);
    insert into public.goods_receipt_lines (id, org_id, receipt_id, po_line_id, variant_id, location_id, lot_id,
                                            serial_nos, qty, unit_cost, total_cost)
    values (v_grl_id, v_po.org_id, v_gr.id, v_pol.id, v_pol.variant_id, v_loc, v_lot, v_serials, v_qty, v_unit, v_total);
    update public.purchase_order_lines set received_qty = received_qty + v_qty where id = v_pol.id;
  end loop;

  if v_done = 0 then
    raise exception 'Nothing to receive' using errcode = '22023';
  end if;

  update public.purchase_orders set
    status = case when not exists (select 1 from public.purchase_order_lines where po_id = v_po.id and received_qty < qty)
                  then 'received'::public.po_status else 'partial'::public.po_status end,
    closed_at = case when not exists (select 1 from public.purchase_order_lines where po_id = v_po.id and received_qty < qty)
                     then now() end,
    updated_at = now()
  where id = v_po.id;
  return v_gr.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Sales orders
--   so_save(p): same shape as po_save with customer_id / delivery_date / customer_ref.
--   so_confirm(id): draft → confirmed, reserves what is available (partial reservation allowed).
--   so_set_status(id, 'cancel'|'close'): releases open reservations.
-- ---------------------------------------------------------------------------
create or replace function public.so_save(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := (p ->> 'org_id')::uuid;
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_wh uuid := (p ->> 'warehouse_id')::uuid;
  v_so public.sales_orders;
  v_customer public.partners;
  v_line jsonb;
  v_no int := 0;
  v_variant uuid;
begin
  perform private.assert_wh_access(v_org, v_wh, 'sales.write');
  v_customer := private.assert_partner(v_org, (p ->> 'customer_id')::uuid, 'customer');
  if jsonb_typeof(p -> 'lines') <> 'array' or jsonb_array_length(p -> 'lines') = 0 then
    raise exception 'At least one line is required' using errcode = '22023';
  end if;

  if v_id is null then
    insert into public.sales_orders (org_id, number, customer_id, warehouse_id, currency, exchange_rate,
      order_date, delivery_date, customer_ref, notes, created_by)
    values (
      v_org, public.next_document_number(v_org, 'sales_order'), v_customer.id, v_wh,
      upper(coalesce(nullif(p ->> 'currency', ''), v_customer.currency)),
      coalesce(nullif(p ->> 'exchange_rate', '')::numeric, 1),
      coalesce(nullif(p ->> 'order_date', '')::date, current_date),
      nullif(p ->> 'delivery_date', '')::date, nullif(p ->> 'customer_ref', ''), nullif(p ->> 'notes', ''),
      (select auth.uid()))
    returning * into v_so;
  else
    select * into v_so from public.sales_orders where id = v_id and org_id = v_org for update;
    if not found then
      raise exception 'Sales order not found' using errcode = 'P0002';
    end if;
    if v_so.status <> 'draft' then
      raise exception 'Only draft orders can be edited' using errcode = 'ST003';
    end if;
    update public.sales_orders set
      customer_id = v_customer.id, warehouse_id = v_wh,
      currency = upper(coalesce(nullif(p ->> 'currency', ''), currency)),
      exchange_rate = coalesce(nullif(p ->> 'exchange_rate', '')::numeric, exchange_rate),
      order_date = coalesce(nullif(p ->> 'order_date', '')::date, order_date),
      delivery_date = nullif(p ->> 'delivery_date', '')::date,
      customer_ref = nullif(p ->> 'customer_ref', ''), notes = nullif(p ->> 'notes', ''),
      updated_at = now()
    where id = v_so.id;
    delete from public.sales_order_lines where so_id = v_so.id;
  end if;

  for v_line in select * from jsonb_array_elements(p -> 'lines') loop
    v_no := v_no + 1;
    v_variant := (v_line ->> 'variant_id')::uuid;
    perform private.assert_sellable_variant(v_org, v_variant);
    insert into public.sales_order_lines (org_id, so_id, line_no, variant_id, description, qty, unit_price, discount_pct, tax_rate)
    values (
      v_org, v_so.id, v_no, v_variant, nullif(v_line ->> 'description', ''),
      (v_line ->> 'qty')::numeric,
      coalesce(nullif(v_line ->> 'unit_price', '')::numeric,
               (select sale_price from public.product_variants where id = v_variant), 0),
      coalesce(nullif(v_line ->> 'discount_pct', '')::numeric, 0),
      coalesce(nullif(v_line ->> 'tax_rate', '')::numeric, private.variant_tax_rate(v_org, v_variant)));
  end loop;

  perform private.recalc_totals('sales_order', v_so.id);
  return v_so.id;
end;
$$;

create or replace function public.so_confirm(p_so_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_so public.sales_orders;
  v_line record;
  v_got numeric;
begin
  select * into v_so from public.sales_orders where id = p_so_id for update;
  if not found then
    raise exception 'Sales order not found' using errcode = 'P0002';
  end if;
  perform private.assert_wh_access(v_so.org_id, v_so.warehouse_id, 'sales.write');
  if v_so.status <> 'draft' then
    raise exception 'Only draft orders can be confirmed' using errcode = 'ST003';
  end if;

  for v_line in
    select id, variant_id, qty from public.sales_order_lines
    where so_id = v_so.id and private.line_is_stockable(variant_id)
    order by variant_id, id
  loop
    v_got := private.reserve(v_so.org_id, v_line.variant_id, v_so.warehouse_id, v_line.qty, true);
    update public.sales_order_lines set reserved_qty = v_got where id = v_line.id;
  end loop;

  update public.sales_orders set status = 'confirmed', confirmed_at = now(), updated_at = now() where id = v_so.id;
end;
$$;

-- Retry reservation for confirmed / partial orders (e.g. after new stock arrived).
create or replace function public.so_reserve(p_so_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_so public.sales_orders;
  v_line record;
  v_got numeric;
begin
  select * into v_so from public.sales_orders where id = p_so_id for update;
  if not found then
    raise exception 'Sales order not found' using errcode = 'P0002';
  end if;
  perform private.assert_wh_access(v_so.org_id, v_so.warehouse_id, 'sales.write');
  if v_so.status not in ('confirmed', 'partial') then
    raise exception 'Order is not open' using errcode = 'ST003';
  end if;
  for v_line in
    select id, variant_id, qty - shipped_qty - reserved_qty as missing from public.sales_order_lines
    where so_id = v_so.id and qty - shipped_qty - reserved_qty > 0 and private.line_is_stockable(variant_id)
    order by variant_id, id
  loop
    v_got := private.reserve(v_so.org_id, v_line.variant_id, v_so.warehouse_id, v_line.missing, true);
    update public.sales_order_lines set reserved_qty = reserved_qty + v_got where id = v_line.id;
  end loop;
end;
$$;

create or replace function public.so_set_status(p_so_id uuid, p_action text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_so public.sales_orders;
  v_line record;
begin
  select * into v_so from public.sales_orders where id = p_so_id for update;
  if not found then
    raise exception 'Sales order not found' using errcode = 'P0002';
  end if;
  perform private.assert_wh_access(v_so.org_id, v_so.warehouse_id, 'sales.write');

  if not ((p_action = 'cancel' and v_so.status in ('draft', 'confirmed')
           and not exists (select 1 from public.shipments where so_id = v_so.id))
          or (p_action = 'close' and v_so.status in ('confirmed', 'partial'))) then
    raise exception 'Invalid status change' using errcode = 'ST003';
  end if;

  for v_line in
    select id, variant_id, reserved_qty from public.sales_order_lines
    where so_id = v_so.id and reserved_qty > 0 order by variant_id, id
  loop
    perform private.reserve(v_so.org_id, v_line.variant_id, v_so.warehouse_id, -v_line.reserved_qty, true);
    update public.sales_order_lines set reserved_qty = 0 where id = v_line.id;
  end loop;

  update public.sales_orders
     set status = case when p_action = 'cancel' then 'cancelled'::public.so_status else 'closed'::public.so_status end,
         closed_at = now(), updated_at = now()
   where id = v_so.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Shipment
--   so_ship(p) = { so_id, idempotency_key?, carrier?, tracking_no?, note?,
--                  lines: [{ so_line_id, qty, location_id, lot_id?, serial_nos? }] }
--   Issues stock (cost = ledger valuation), consumes the line's reservation first.
-- ---------------------------------------------------------------------------
create or replace function public.so_ship(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_so public.sales_orders;
  v_idem text := nullif(p ->> 'idempotency_key', '');
  v_sh public.shipments;
  v_line jsonb;
  v_sol public.sales_order_lines;
  v_qty numeric;
  v_loc uuid;
  v_lot uuid;
  v_serials text[];
  v_total numeric;
  v_shl_id uuid;
  v_release numeric;
  v_existing uuid;
  v_done int := 0;
begin
  select * into v_so from public.sales_orders where id = (p ->> 'so_id')::uuid for update;
  if not found then
    raise exception 'Sales order not found' using errcode = 'P0002';
  end if;
  perform private.assert_stock_access(v_so.org_id, v_so.warehouse_id);

  if v_idem is not null then
    select id into v_existing from public.shipments where org_id = v_so.org_id and idempotency_key = v_idem;
    if found then return v_existing; end if;
  end if;
  if v_so.status not in ('confirmed', 'partial') then
    raise exception 'Order is not open for shipping' using errcode = 'ST003';
  end if;
  if jsonb_typeof(p -> 'lines') <> 'array' or jsonb_array_length(p -> 'lines') = 0 then
    raise exception 'At least one line is required' using errcode = '22023';
  end if;

  insert into public.shipments (org_id, number, so_id, warehouse_id, carrier, tracking_no, note, idempotency_key, posted_by)
  values (v_so.org_id, public.next_document_number(v_so.org_id, 'shipment'), v_so.id, v_so.warehouse_id,
          nullif(p ->> 'carrier', ''), nullif(p ->> 'tracking_no', ''), nullif(p ->> 'note', ''), v_idem,
          (select auth.uid()))
  returning * into v_sh;

  for v_line in
    select e from jsonb_array_elements(p -> 'lines') e
    order by (select variant_id from public.sales_order_lines where id = (e ->> 'so_line_id')::uuid), e ->> 'location_id'
  loop
    v_qty := (v_line ->> 'qty')::numeric;
    continue when v_qty is null or v_qty = 0;
    select * into v_sol from public.sales_order_lines
    where id = (v_line ->> 'so_line_id')::uuid and so_id = v_so.id for update;
    if not found then
      raise exception 'Order line not found' using errcode = 'P0002';
    end if;
    if v_qty < 0 or v_sol.shipped_qty + v_qty > v_sol.qty then
      raise exception 'Shipped quantity exceeds ordered quantity' using errcode = 'ST003';
    end if;
    v_done := v_done + 1;

    if private.line_is_stockable(v_sol.variant_id) then
      v_loc := (v_line ->> 'location_id')::uuid;
      perform private.assert_location_in_warehouse(v_loc, v_so.warehouse_id);
      v_lot := nullif(v_line ->> 'lot_id', '')::uuid;
      if v_lot is null and (select p2.tracking from public.product_variants v2
                            join public.products p2 on p2.id = v2.product_id where v2.id = v_sol.variant_id) = 'lot' then
        raise exception 'Lot is required' using errcode = 'ST002';
      end if;
      v_serials := case when jsonb_typeof(v_line -> 'serial_nos') = 'array'
                        then array(select jsonb_array_elements_text(v_line -> 'serial_nos')) end;

      -- Release the reservation first so stock_costs is locked before the level row of a new
      -- variant is touched elsewhere (lock order: level → cost is kept inside apply_movement).
      v_release := least(v_sol.reserved_qty, v_qty);
      v_shl_id := gen_random_uuid();
      v_total := private.post_line(v_so.org_id, 'issue', v_sol.variant_id, v_loc, v_lot, v_serials, -v_qty, null,
                                   'shipment', v_sh.id, v_shl_id, null, v_sh.note,
                                   'sh:' || v_sh.id || ':' || v_shl_id);
      if v_release > 0 then
        perform private.reserve(v_so.org_id, v_sol.variant_id, v_so.warehouse_id, -v_release, true);
      end if;
      insert into public.shipment_lines (id, org_id, shipment_id, so_line_id, variant_id, location_id, lot_id,
                                         serial_nos, qty, total_cost)
      values (v_shl_id, v_so.org_id, v_sh.id, v_sol.id, v_sol.variant_id, v_loc, v_lot, v_serials, v_qty, -v_total);
    else
      v_release := 0;
    end if;
    update public.sales_order_lines
       set shipped_qty = shipped_qty + v_qty, reserved_qty = reserved_qty - v_release
     where id = v_sol.id;
  end loop;

  if v_done = 0 then
    raise exception 'Nothing to ship' using errcode = '22023';
  end if;

  update public.sales_orders set
    status = case when not exists (select 1 from public.sales_order_lines where so_id = v_so.id and shipped_qty < qty)
                  then 'shipped'::public.so_status else 'partial'::public.so_status end,
    closed_at = case when not exists (select 1 from public.sales_order_lines where so_id = v_so.id and shipped_qty < qty)
                     then now() end,
    updated_at = now()
  where id = v_so.id;
  return v_sh.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Returns
--   return_post(p) = { org_id, direction, partner_id, warehouse_id, so_id?|po_id?, reason?, idempotency_key?,
--     lines: [{ variant_id, location_id, qty, lot_id?|lot_no?, expiry_date?, serial_nos?,
--               disposition?: 'restock'|'scrap', so_line_id?|po_line_id? }] }
--   customer + restock → return_in at the original shipment cost (or current average)
--   customer + scrap   → recorded only (no stock comes back)
--   supplier           → return_out from the location
-- ---------------------------------------------------------------------------
create or replace function public.return_post(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := (p ->> 'org_id')::uuid;
  v_wh uuid := (p ->> 'warehouse_id')::uuid;
  v_dir public.return_direction := (p ->> 'direction')::public.return_direction;
  v_idem text := nullif(p ->> 'idempotency_key', '');
  v_ret public.returns;
  v_line jsonb;
  v_no int := 0;
  v_variant uuid;
  v_qty numeric;
  v_loc uuid;
  v_lot uuid;
  v_serials text[];
  v_disp public.return_disposition;
  v_sol public.sales_order_lines;
  v_pol public.purchase_order_lines;
  v_unit numeric;
  v_total numeric;
  v_rl_id uuid;
  v_existing uuid;
begin
  perform private.assert_stock_access(v_org, v_wh);
  perform private.assert_partner(v_org, (p ->> 'partner_id')::uuid,
                                 case when v_dir = 'customer' then 'customer' else 'supplier' end);
  if v_idem is not null then
    select id into v_existing from public.returns where org_id = v_org and idempotency_key = v_idem;
    if found then return v_existing; end if;
  end if;
  if jsonb_typeof(p -> 'lines') <> 'array' or jsonb_array_length(p -> 'lines') = 0 then
    raise exception 'At least one line is required' using errcode = '22023';
  end if;
  if v_dir = 'customer' and nullif(p ->> 'so_id', '') is not null and not exists (
       select 1 from public.sales_orders where id = (p ->> 'so_id')::uuid and org_id = v_org
         and customer_id = (p ->> 'partner_id')::uuid) then
    raise exception 'Sales order not found' using errcode = 'P0002';
  end if;
  if v_dir = 'supplier' and nullif(p ->> 'po_id', '') is not null and not exists (
       select 1 from public.purchase_orders where id = (p ->> 'po_id')::uuid and org_id = v_org
         and supplier_id = (p ->> 'partner_id')::uuid) then
    raise exception 'Purchase order not found' using errcode = 'P0002';
  end if;

  insert into public.returns (org_id, number, direction, partner_id, warehouse_id, so_id, po_id, reason, idempotency_key, posted_by)
  values (v_org, public.next_document_number(v_org, 'return'), v_dir, (p ->> 'partner_id')::uuid, v_wh,
          case when v_dir = 'customer' then nullif(p ->> 'so_id', '')::uuid end,
          case when v_dir = 'supplier' then nullif(p ->> 'po_id', '')::uuid end,
          nullif(p ->> 'reason', ''), v_idem, (select auth.uid()))
  returning * into v_ret;

  for v_line in
    select e from jsonb_array_elements(p -> 'lines') e order by e ->> 'variant_id', e ->> 'location_id'
  loop
    v_no := v_no + 1;
    v_variant := (v_line ->> 'variant_id')::uuid;
    v_qty := (v_line ->> 'qty')::numeric;
    if v_qty is null or v_qty <= 0 then
      raise exception 'Quantity must be positive' using errcode = '22023';
    end if;
    perform private.assert_sellable_variant(v_org, v_variant);
    v_loc := (v_line ->> 'location_id')::uuid;
    perform private.assert_location_in_warehouse(v_loc, v_wh);
    v_disp := coalesce(nullif(v_line ->> 'disposition', ''), 'restock')::public.return_disposition;
    v_serials := case when jsonb_typeof(v_line -> 'serial_nos') = 'array'
                      then array(select jsonb_array_elements_text(v_line -> 'serial_nos')) end;
    v_unit := null;
    v_total := 0;
    v_sol := null;
    v_pol := null;

    if v_dir = 'customer' and nullif(v_line ->> 'so_line_id', '') is not null then
      select * into v_sol from public.sales_order_lines
      where id = (v_line ->> 'so_line_id')::uuid and so_id = v_ret.so_id and variant_id = v_variant for update;
      if not found then
        raise exception 'Order line not found' using errcode = 'P0002';
      end if;
      if v_sol.returned_qty + v_qty > v_sol.shipped_qty then
        raise exception 'Returned quantity exceeds shipped quantity' using errcode = 'ST003';
      end if;
      -- Original shipment cost of this order line.
      select sum(sl.total_cost) / nullif(sum(sl.qty), 0) into v_unit
      from public.shipment_lines sl where sl.so_line_id = v_sol.id;
      update public.sales_order_lines set returned_qty = returned_qty + v_qty where id = v_sol.id;
    elsif v_dir = 'supplier' and nullif(v_line ->> 'po_line_id', '') is not null then
      select * into v_pol from public.purchase_order_lines
      where id = (v_line ->> 'po_line_id')::uuid and po_id = v_ret.po_id and variant_id = v_variant for update;
      if not found then
        raise exception 'Order line not found' using errcode = 'P0002';
      end if;
      if v_pol.returned_qty + v_qty > v_pol.received_qty then
        raise exception 'Returned quantity exceeds received quantity' using errcode = 'ST003';
      end if;
      update public.purchase_order_lines set returned_qty = returned_qty + v_qty where id = v_pol.id;
    end if;

    v_rl_id := gen_random_uuid();
    if private.line_is_stockable(v_variant) then
      if v_dir = 'customer' and v_disp = 'restock' then
        v_lot := private.resolve_lot(v_org, v_variant, v_line, true);
        v_total := private.post_line(v_org, 'return_in', v_variant, v_loc, v_lot, v_serials, v_qty, v_unit,
                                     'return', v_ret.id, v_rl_id, 'return', v_ret.reason,
                                     'rt:' || v_ret.id || ':' || v_rl_id);
      elsif v_dir = 'supplier' then
        v_lot := nullif(v_line ->> 'lot_id', '')::uuid;
        if v_lot is null and (select p2.tracking from public.product_variants v2
                              join public.products p2 on p2.id = v2.product_id where v2.id = v_variant) = 'lot' then
          raise exception 'Lot is required' using errcode = 'ST002';
        end if;
        v_total := -private.post_line(v_org, 'return_out', v_variant, v_loc, v_lot, v_serials, -v_qty, null,
                                      'return', v_ret.id, v_rl_id, 'return', v_ret.reason,
                                      'rt:' || v_ret.id || ':' || v_rl_id);
      else
        v_lot := null;
      end if;
    end if;

    insert into public.return_lines (id, org_id, return_id, line_no, variant_id, location_id, lot_id, serial_nos, qty,
                                     disposition, so_line_id, po_line_id, total_cost)
    values (v_rl_id, v_org, v_ret.id, v_no, v_variant, v_loc, v_lot, v_serials, v_qty,
            v_disp, v_sol.id, v_pol.id, coalesce(v_total, 0));
  end loop;
  return v_ret.id;
end;
$$;

-- Ledger movements created by commercial documents are corrected with documents (returns), never reversed.
create or replace function private.block_commerce_reversal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.movement_type = 'reversal' and new.source_doc_type in ('goods_receipt', 'shipment', 'return') then
    raise exception 'Use a return to correct order movements' using errcode = 'ST003';
  end if;
  return new;
end;
$$;
create trigger stock_movements_block_commerce_reversal before insert on public.stock_movements
  for each row execute function private.block_commerce_reversal();

-- ---------------------------------------------------------------------------
-- Invoices
--   invoice_from_order(type, order_id): draft with delivered-but-not-invoiced quantities.
--   invoice_save(p): manual draft (header + replace lines).
--     p = { id?, org_id, type, partner_id, partner_ref?, issue_date?, due_date?, currency?, exchange_rate?, notes?,
--           lines: [{ description, qty, unit_price, discount_pct?, tax_rate?, variant_id? }] }
--   invoice_issue(id) / invoice_void(id)
-- ---------------------------------------------------------------------------
create or replace function private.invoice_number(p_org uuid, p_type public.invoice_type)
returns text
language sql
security definer
set search_path = ''
as $$
  select public.next_document_number(p_org, case when p_type = 'sales' then 'invoice' else 'purchase_invoice' end);
$$;

create or replace function public.invoice_from_order(p_type public.invoice_type, p_order_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inv public.invoices;
  v_so public.sales_orders;
  v_po public.purchase_orders;
  v_partner public.partners;
  v_no int := 0;
  v_line record;
begin
  if p_type = 'sales' then
    select * into v_so from public.sales_orders where id = p_order_id;
    if not found then raise exception 'Order not found' using errcode = 'P0002'; end if;
    perform private.assert_perm(v_so.org_id, 'finance.write');
    select * into v_partner from public.partners where id = v_so.customer_id;
    insert into public.invoices (org_id, type, number, partner_id, so_id, due_date, currency, exchange_rate, created_by)
    values (v_so.org_id, 'sales', private.invoice_number(v_so.org_id, 'sales'), v_so.customer_id, v_so.id,
            current_date + v_partner.payment_terms_days, v_so.currency, v_so.exchange_rate, (select auth.uid()))
    returning * into v_inv;
    for v_line in
      select l.*, p.name || coalesce(' · ' || v.name, '') as label
      from public.sales_order_lines l join public.product_variants v on v.id = l.variant_id
      join public.products p on p.id = v.product_id
      where l.so_id = v_so.id and l.shipped_qty - l.returned_qty - l.invoiced_qty > 0 order by l.line_no
    loop
      v_no := v_no + 1;
      insert into public.invoice_lines (org_id, invoice_id, line_no, variant_id, so_line_id, description, qty, unit_price, discount_pct, tax_rate)
      values (v_so.org_id, v_inv.id, v_no, v_line.variant_id, v_line.id, coalesce(v_line.description, v_line.label),
              v_line.shipped_qty - v_line.returned_qty - v_line.invoiced_qty, v_line.unit_price, v_line.discount_pct, v_line.tax_rate);
    end loop;
  else
    select * into v_po from public.purchase_orders where id = p_order_id;
    if not found then raise exception 'Order not found' using errcode = 'P0002'; end if;
    perform private.assert_perm(v_po.org_id, 'finance.write');
    select * into v_partner from public.partners where id = v_po.supplier_id;
    insert into public.invoices (org_id, type, number, partner_id, po_id, partner_ref, due_date, currency, exchange_rate, created_by)
    values (v_po.org_id, 'purchase', private.invoice_number(v_po.org_id, 'purchase'), v_po.supplier_id, v_po.id,
            v_po.supplier_ref, current_date + v_partner.payment_terms_days, v_po.currency, v_po.exchange_rate, (select auth.uid()))
    returning * into v_inv;
    for v_line in
      select l.*, p.name || coalesce(' · ' || v.name, '') as label
      from public.purchase_order_lines l join public.product_variants v on v.id = l.variant_id
      join public.products p on p.id = v.product_id
      where l.po_id = v_po.id and l.received_qty - l.returned_qty - l.invoiced_qty > 0 order by l.line_no
    loop
      v_no := v_no + 1;
      insert into public.invoice_lines (org_id, invoice_id, line_no, variant_id, po_line_id, description, qty, unit_price, discount_pct, tax_rate)
      values (v_po.org_id, v_inv.id, v_no, v_line.variant_id, v_line.id, coalesce(v_line.description, v_line.label),
              v_line.received_qty - v_line.returned_qty - v_line.invoiced_qty, v_line.unit_price, v_line.discount_pct, v_line.tax_rate);
    end loop;
  end if;

  if v_no = 0 then
    raise exception 'Nothing to invoice' using errcode = 'ST003';
  end if;
  perform private.recalc_totals('invoice', v_inv.id);
  return v_inv.id;
end;
$$;

create or replace function public.invoice_save(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := (p ->> 'org_id')::uuid;
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_type public.invoice_type := (p ->> 'type')::public.invoice_type;
  v_partner public.partners;
  v_inv public.invoices;
  v_line jsonb;
  v_no int := 0;
  v_variant uuid;
begin
  perform private.assert_perm(v_org, 'finance.write');
  v_partner := private.assert_partner(v_org, (p ->> 'partner_id')::uuid,
                                      case when v_type = 'sales' then 'customer' else 'supplier' end);
  if jsonb_typeof(p -> 'lines') <> 'array' or jsonb_array_length(p -> 'lines') = 0 then
    raise exception 'At least one line is required' using errcode = '22023';
  end if;

  if v_id is null then
    insert into public.invoices (org_id, type, number, partner_id, partner_ref, issue_date, due_date, currency,
                                 exchange_rate, notes, created_by)
    values (v_org, v_type, private.invoice_number(v_org, v_type), v_partner.id, nullif(p ->> 'partner_ref', ''),
            coalesce(nullif(p ->> 'issue_date', '')::date, current_date),
            coalesce(nullif(p ->> 'due_date', '')::date, current_date + v_partner.payment_terms_days),
            upper(coalesce(nullif(p ->> 'currency', ''), v_partner.currency)),
            coalesce(nullif(p ->> 'exchange_rate', '')::numeric, 1), nullif(p ->> 'notes', ''), (select auth.uid()))
    returning * into v_inv;
  else
    select * into v_inv from public.invoices where id = v_id and org_id = v_org for update;
    if not found then
      raise exception 'Invoice not found' using errcode = 'P0002';
    end if;
    if v_inv.status <> 'draft' then
      raise exception 'Only draft invoices can be edited' using errcode = 'ST003';
    end if;
    if v_inv.so_id is not null or v_inv.po_id is not null then
      -- Order-linked drafts: header only; quantities follow the order.
      update public.invoices set partner_ref = nullif(p ->> 'partner_ref', ''),
        issue_date = coalesce(nullif(p ->> 'issue_date', '')::date, issue_date),
        due_date = nullif(p ->> 'due_date', '')::date, notes = nullif(p ->> 'notes', ''), updated_at = now()
      where id = v_inv.id;
      return v_inv.id;
    end if;
    update public.invoices set partner_id = v_partner.id, partner_ref = nullif(p ->> 'partner_ref', ''),
      issue_date = coalesce(nullif(p ->> 'issue_date', '')::date, issue_date),
      due_date = nullif(p ->> 'due_date', '')::date,
      currency = upper(coalesce(nullif(p ->> 'currency', ''), currency)),
      exchange_rate = coalesce(nullif(p ->> 'exchange_rate', '')::numeric, exchange_rate),
      notes = nullif(p ->> 'notes', ''), updated_at = now()
    where id = v_inv.id;
    delete from public.invoice_lines where invoice_id = v_inv.id;
  end if;

  for v_line in select * from jsonb_array_elements(p -> 'lines') loop
    v_no := v_no + 1;
    v_variant := nullif(v_line ->> 'variant_id', '')::uuid;
    if v_variant is not null then
      perform private.assert_sellable_variant(v_org, v_variant);
    end if;
    insert into public.invoice_lines (org_id, invoice_id, line_no, variant_id, description, qty, unit_price, discount_pct, tax_rate)
    values (v_org, v_inv.id, v_no, v_variant, v_line ->> 'description', (v_line ->> 'qty')::numeric,
            coalesce(nullif(v_line ->> 'unit_price', '')::numeric, 0),
            coalesce(nullif(v_line ->> 'discount_pct', '')::numeric, 0),
            coalesce(nullif(v_line ->> 'tax_rate', '')::numeric,
                     case when v_variant is not null then private.variant_tax_rate(v_org, v_variant) else 0 end));
  end loop;
  perform private.recalc_totals('invoice', v_inv.id);
  return v_inv.id;
end;
$$;

-- p_action: 'issue' (draft → issued, books invoiced qty on order lines), 'void' (no payments), 'delete' (draft only)
create or replace function public.invoice_set_status(p_invoice_id uuid, p_action text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inv public.invoices;
  v_sign int;
  v_line record;
begin
  select * into v_inv from public.invoices where id = p_invoice_id for update;
  if not found then
    raise exception 'Invoice not found' using errcode = 'P0002';
  end if;
  perform private.assert_perm(v_inv.org_id, 'finance.write');

  if p_action = 'delete' and v_inv.status = 'draft' then
    delete from public.invoices where id = v_inv.id;
    return;
  elsif p_action = 'issue' and v_inv.status = 'draft' then
    v_sign := 1;
  elsif p_action = 'void' and v_inv.status = 'issued' and v_inv.paid_total = 0 then
    v_sign := -1;
  else
    raise exception 'Invalid status change' using errcode = 'ST003';
  end if;

  for v_line in
    select so_line_id, po_line_id, qty from public.invoice_lines where invoice_id = v_inv.id order by line_no
  loop
    if v_line.so_line_id is not null then
      update public.sales_order_lines set invoiced_qty = invoiced_qty + v_sign * v_line.qty where id = v_line.so_line_id;
      if v_sign > 0 and exists (select 1 from public.sales_order_lines where id = v_line.so_line_id
                                and invoiced_qty > shipped_qty - returned_qty) then
        raise exception 'Invoiced quantity exceeds delivered quantity' using errcode = 'ST003';
      end if;
    elsif v_line.po_line_id is not null then
      update public.purchase_order_lines set invoiced_qty = invoiced_qty + v_sign * v_line.qty where id = v_line.po_line_id;
      if v_sign > 0 and exists (select 1 from public.purchase_order_lines where id = v_line.po_line_id
                                and invoiced_qty > received_qty - returned_qty) then
        raise exception 'Invoiced quantity exceeds received quantity' using errcode = 'ST003';
      end if;
    end if;
  end loop;

  update public.invoices set
    status = case when v_sign > 0 then 'issued'::public.invoice_status else 'void'::public.invoice_status end,
    issued_at = case when v_sign > 0 then now() else issued_at end,
    voided_at = case when v_sign < 0 then now() end,
    updated_at = now()
  where id = v_inv.id;
end;
$$;

-- payment_record(p) = { invoice_id, amount, method?, paid_at?, reference?, note?, idempotency_key? }
create or replace function public.payment_record(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inv public.invoices;
  v_amount numeric := (p ->> 'amount')::numeric;
  v_idem text := nullif(p ->> 'idempotency_key', '');
  v_pay public.payments;
begin
  select * into v_inv from public.invoices where id = (p ->> 'invoice_id')::uuid for update;
  if not found then
    raise exception 'Invoice not found' using errcode = 'P0002';
  end if;
  perform private.assert_perm(v_inv.org_id, 'finance.write');
  if v_idem is not null then
    select * into v_pay from public.payments where org_id = v_inv.org_id and idempotency_key = v_idem;
    if found then return v_pay.id; end if;
  end if;
  if v_inv.status not in ('issued', 'partially_paid') then
    raise exception 'Invoice is not open for payment' using errcode = 'ST003';
  end if;
  if v_amount is null or v_amount <= 0 or v_inv.paid_total + v_amount > v_inv.total then
    raise exception 'Payment exceeds open balance' using errcode = '22023';
  end if;

  insert into public.payments (org_id, number, invoice_id, partner_id, amount, currency, method, paid_at, reference, note, idempotency_key)
  values (v_inv.org_id, public.next_document_number(v_inv.org_id, 'payment'), v_inv.id, v_inv.partner_id, v_amount,
          v_inv.currency, coalesce(nullif(p ->> 'method', ''), 'bank')::public.payment_method,
          coalesce(nullif(p ->> 'paid_at', '')::date, current_date), nullif(p ->> 'reference', ''),
          nullif(p ->> 'note', ''), v_idem)
  returning * into v_pay;

  update public.invoices set
    paid_total = paid_total + v_amount,
    status = case when paid_total + v_amount >= total then 'paid'::public.invoice_status
                  else 'partially_paid'::public.invoice_status end,
    updated_at = now()
  where id = v_inv.id;
  return v_pay.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Views
-- ---------------------------------------------------------------------------
-- Warehouse-level availability now subtracts order reservations (stock_costs.reserved).
drop view public.v_stock_by_variant;
create view public.v_stock_by_variant with (security_invoker = on) as
select
  sl.org_id, sl.variant_id, v.product_id, sl.warehouse_id,
  p.name as product_name, v.sku, v.name as variant_name, v.option_values,
  w.code as warehouse_code, w.name as warehouse_name, u.code as uom_code, p.category_id,
  sum(sl.on_hand) as on_hand,
  coalesce(max(sc.reserved), 0) as reserved,
  sum(sl.on_hand) - coalesce(max(sc.reserved), 0) as available,
  max(sl.last_movement_at) as last_movement_at,
  coalesce(max(sc.avg_cost), 0) as avg_cost,
  round(sum(sl.on_hand) * coalesce(max(sc.avg_cost), 0), 4) as stock_value,
  v.reorder_point,
  (v.reorder_point > 0 and sum(sl.on_hand) - coalesce(max(sc.reserved), 0) <= v.reorder_point) as is_low
from public.stock_levels sl
join public.product_variants v on v.id = sl.variant_id
join public.products p on p.id = v.product_id
join public.warehouses w on w.id = sl.warehouse_id
join public.uoms u on u.id = p.base_uom_id
left join public.stock_costs sc
  on sc.org_id = sl.org_id and sc.variant_id = sl.variant_id and sc.warehouse_id = sl.warehouse_id
group by sl.org_id, sl.variant_id, v.product_id, sl.warehouse_id, p.name, v.sku, v.name, v.option_values,
         w.code, w.name, u.code, p.category_id, v.reorder_point;

drop view public.v_stock_movements;
create view public.v_stock_movements with (security_invoker = on) as
select
  m.*, p.name as product_name, v.sku, v.name as variant_name, v.option_values,
  w.code as warehouse_code, l.code as location_code, lt.lot_no, s.serial_no,
  pf.full_name as performed_by_name,
  coalesce(d.number, t.number, c.number, gr.number, sh.number, rt.number) as source_number,
  exists (select 1 from public.stock_movements r where r.reverses_movement_id = m.id) as is_reversed
from public.stock_movements m
join public.product_variants v on v.id = m.variant_id
join public.products p on p.id = v.product_id
join public.warehouses w on w.id = m.warehouse_id
join public.locations l on l.id = m.location_id
left join public.lots lt on lt.id = m.lot_id
left join public.serials s on s.id = m.serial_id
left join public.profiles pf on pf.id = m.performed_by
left join public.stock_documents d on m.source_doc_type = 'stock_document' and d.id = m.source_doc_id
left join public.stock_transfers t on m.source_doc_type = 'stock_transfer' and t.id = m.source_doc_id
left join public.stock_counts c on m.source_doc_type = 'stock_count' and c.id = m.source_doc_id
left join public.goods_receipts gr on m.source_doc_type = 'goods_receipt' and gr.id = m.source_doc_id
left join public.shipments sh on m.source_doc_type = 'shipment' and sh.id = m.source_doc_id
left join public.returns rt on m.source_doc_type = 'return' and rt.id = m.source_doc_id;

-- Open balances per partner (issued, not void). Positive = they owe us (sales) / we owe them (purchase).
create view public.v_partner_balances with (security_invoker = on) as
select
  i.org_id, i.partner_id,
  coalesce(sum(i.total - i.paid_total) filter (where i.type = 'sales'), 0) as receivable,
  coalesce(sum(i.total - i.paid_total) filter (where i.type = 'purchase'), 0) as payable,
  coalesce(sum(i.total - i.paid_total) filter (where i.type = 'sales' and i.due_date < current_date), 0) as overdue_receivable
from public.invoices i
where i.status in ('issued', 'partially_paid')
group by i.org_id, i.partner_id;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.partners enable row level security;
alter table public.purchase_orders enable row level security;
alter table public.purchase_order_lines enable row level security;
alter table public.goods_receipts enable row level security;
alter table public.goods_receipt_lines enable row level security;
alter table public.sales_orders enable row level security;
alter table public.sales_order_lines enable row level security;
alter table public.shipments enable row level security;
alter table public.shipment_lines enable row level security;
alter table public.returns enable row level security;
alter table public.return_lines enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_lines enable row level security;
alter table public.payments enable row level security;

-- Partners: readable by anyone working with purchasing, sales or finance; writable by purchasing/sales.
create policy partners_select on public.partners for select to authenticated
  using ((select private.has_perm(org_id, 'purchasing.read')) or (select private.has_perm(org_id, 'sales.read'))
         or (select private.has_perm(org_id, 'finance.read')));
create policy partners_insert on public.partners for insert to authenticated
  with check ((select private.has_perm(org_id, 'purchasing.write')) or (select private.has_perm(org_id, 'sales.write')));
create policy partners_update on public.partners for update to authenticated
  using ((select private.has_perm(org_id, 'purchasing.write')) or (select private.has_perm(org_id, 'sales.write')))
  with check ((select private.has_perm(org_id, 'purchasing.write')) or (select private.has_perm(org_id, 'sales.write')));

-- Orders and their stock documents: module read perm + warehouse visibility (branch-scoped by warehouses RLS).
create policy purchase_orders_select on public.purchase_orders for select to authenticated
  using ((select private.has_perm(org_id, 'purchasing.read'))
         and exists (select 1 from public.warehouses w where w.id = purchase_orders.warehouse_id));
create policy purchase_order_lines_select on public.purchase_order_lines for select to authenticated
  using (exists (select 1 from public.purchase_orders o where o.id = purchase_order_lines.po_id));
create policy goods_receipts_select on public.goods_receipts for select to authenticated
  using ((select private.has_perm(org_id, 'purchasing.read'))
         and exists (select 1 from public.warehouses w where w.id = goods_receipts.warehouse_id));
create policy goods_receipt_lines_select on public.goods_receipt_lines for select to authenticated
  using (exists (select 1 from public.goods_receipts g where g.id = goods_receipt_lines.receipt_id));
create policy sales_orders_select on public.sales_orders for select to authenticated
  using ((select private.has_perm(org_id, 'sales.read'))
         and exists (select 1 from public.warehouses w where w.id = sales_orders.warehouse_id));
create policy sales_order_lines_select on public.sales_order_lines for select to authenticated
  using (exists (select 1 from public.sales_orders o where o.id = sales_order_lines.so_id));
create policy shipments_select on public.shipments for select to authenticated
  using ((select private.has_perm(org_id, 'sales.read'))
         and exists (select 1 from public.warehouses w where w.id = shipments.warehouse_id));
create policy shipment_lines_select on public.shipment_lines for select to authenticated
  using (exists (select 1 from public.shipments s where s.id = shipment_lines.shipment_id));
create policy returns_select on public.returns for select to authenticated
  using (((select private.has_perm(org_id, 'sales.read')) or (select private.has_perm(org_id, 'purchasing.read'))
          or (select private.has_perm(org_id, 'stock.read')))
         and exists (select 1 from public.warehouses w where w.id = returns.warehouse_id));
create policy return_lines_select on public.return_lines for select to authenticated
  using (exists (select 1 from public.returns r where r.id = return_lines.return_id));
create policy invoices_select on public.invoices for select to authenticated
  using ((select private.has_perm(org_id, 'finance.read')));
create policy invoice_lines_select on public.invoice_lines for select to authenticated
  using (exists (select 1 from public.invoices i where i.id = invoice_lines.invoice_id));
create policy payments_select on public.payments for select to authenticated
  using ((select private.has_perm(org_id, 'finance.read')));

revoke insert, update, delete, truncate on
  public.purchase_orders, public.purchase_order_lines, public.goods_receipts, public.goods_receipt_lines,
  public.sales_orders, public.sales_order_lines, public.shipments, public.shipment_lines,
  public.returns, public.return_lines, public.invoices, public.invoice_lines, public.payments
  from anon, authenticated;
revoke delete, truncate on public.partners from anon, authenticated;
revoke all on
  public.partners, public.purchase_orders, public.purchase_order_lines, public.goods_receipts,
  public.goods_receipt_lines, public.sales_orders, public.sales_order_lines, public.shipments,
  public.shipment_lines, public.returns, public.return_lines, public.invoices, public.invoice_lines,
  public.payments, public.v_stock_by_variant, public.v_stock_movements, public.v_partner_balances
  from anon;
grant select on public.v_stock_by_variant, public.v_stock_movements, public.v_partner_balances to authenticated;

-- Audit + timestamps
create trigger partners_updated_at before update on public.partners
  for each row execute function private.set_updated_at();
create trigger partners_audit after insert or update or delete on public.partners
  for each row execute function private.audit_row();
create trigger purchase_orders_audit after insert or update or delete on public.purchase_orders
  for each row execute function private.audit_row();
create trigger sales_orders_audit after insert or update or delete on public.sales_orders
  for each row execute function private.audit_row();
create trigger goods_receipts_audit after insert or update or delete on public.goods_receipts
  for each row execute function private.audit_row();
create trigger shipments_audit after insert or update or delete on public.shipments
  for each row execute function private.audit_row();
create trigger returns_audit after insert or update or delete on public.returns
  for each row execute function private.audit_row();
create trigger invoices_audit after insert or update or delete on public.invoices
  for each row execute function private.audit_row();
create trigger payments_audit after insert on public.payments
  for each row execute function private.audit_row();

-- ---------------------------------------------------------------------------
-- Function privileges
-- ---------------------------------------------------------------------------
revoke execute on function
  public.po_save(jsonb), public.po_set_status(uuid, text), public.po_receive(jsonb),
  public.so_save(jsonb), public.so_confirm(uuid), public.so_reserve(uuid), public.so_set_status(uuid, text),
  public.so_ship(jsonb), public.return_post(jsonb),
  public.invoice_from_order(public.invoice_type, uuid), public.invoice_save(jsonb),
  public.invoice_set_status(uuid, text), public.payment_record(jsonb)
  from public, anon;
grant execute on function
  public.po_save(jsonb), public.po_set_status(uuid, text), public.po_receive(jsonb),
  public.so_save(jsonb), public.so_confirm(uuid), public.so_reserve(uuid), public.so_set_status(uuid, text),
  public.so_ship(jsonb), public.return_post(jsonb),
  public.invoice_from_order(public.invoice_type, uuid), public.invoice_save(jsonb),
  public.invoice_set_status(uuid, text), public.payment_record(jsonb)
  to authenticated;

revoke execute on function
  private.reserve(uuid, uuid, uuid, numeric, boolean),
  private.evaluate_reorder_for(uuid, uuid, uuid),
  private.recalc_totals(text, uuid),
  private.invoice_number(uuid, public.invoice_type)
  from public, anon, authenticated;
