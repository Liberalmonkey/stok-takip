-- Phase 4: immutable stock ledger, stock level projection, valuation (WAC / FIFO),
-- stock documents (receipt / issue / adjustment / opening), transfers, counts,
-- lots / serials and reorder alerts.
--
-- Invariants:
--   * stock_movements is append-only; corrections are reversal movements.
--   * stock_levels / stock_costs / cost_layers are projections written only by
--     SECURITY DEFINER functions in this file (no client write grants).
--   * For every (variant, location, lot): stock_levels.on_hand = sum(stock_movements.qty).

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.movement_type as enum (
  'opening', 'receipt', 'issue', 'transfer_out', 'transfer_in', 'adjustment', 'count',
  'return_in', 'return_out', 'production_consume', 'production_output', 'reversal'
);
create type public.serial_status as enum ('in_stock', 'in_transit', 'shipped', 'scrapped', 'returned');
create type public.stock_doc_kind as enum ('receipt', 'issue', 'adjustment', 'opening');
create type public.transfer_status as enum ('draft', 'in_transit', 'received', 'cancelled');
create type public.count_status as enum ('counting', 'posted', 'cancelled');

-- ---------------------------------------------------------------------------
-- Lots & serials
-- ---------------------------------------------------------------------------
create table public.lots (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  variant_id uuid not null references public.product_variants (id) on delete restrict,
  lot_no text not null check (char_length(lot_no) between 1 and 64),
  mfg_date date,
  expiry_date date,
  created_at timestamptz not null default now(),
  unique (org_id, variant_id, lot_no)
);
create index lots_org_expiry_idx on public.lots (org_id, expiry_date);
create index lots_variant_idx on public.lots (variant_id);

create table public.serials (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  variant_id uuid not null references public.product_variants (id) on delete restrict,
  serial_no text not null check (char_length(serial_no) between 1 and 128),
  status public.serial_status not null default 'in_stock',
  location_id uuid references public.locations (id) on delete restrict,
  lot_id uuid references public.lots (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, variant_id, serial_no)
);
create index serials_org_idx on public.serials (org_id);
create index serials_location_idx on public.serials (location_id);

-- ---------------------------------------------------------------------------
-- Ledger
-- ---------------------------------------------------------------------------
create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  movement_type public.movement_type not null,
  variant_id uuid not null references public.product_variants (id) on delete restrict,
  warehouse_id uuid not null references public.warehouses (id) on delete restrict,
  location_id uuid not null references public.locations (id) on delete restrict,
  lot_id uuid references public.lots (id) on delete restrict,
  serial_id uuid references public.serials (id) on delete restrict,
  qty numeric(18, 4) not null check (qty <> 0),
  unit_cost numeric(18, 6) not null default 0,
  total_cost numeric(18, 4) not null default 0,
  currency char(3) not null,
  source_doc_type text,
  source_doc_id uuid,
  source_line_id uuid,
  reason_code text,
  note text,
  reverses_movement_id uuid references public.stock_movements (id) on delete restrict,
  idempotency_key text,
  performed_by uuid references auth.users (id) on delete set null,
  performed_at timestamptz not null default now()
);
create index stock_movements_variant_idx on public.stock_movements (org_id, variant_id, performed_at desc);
create index stock_movements_org_time_idx on public.stock_movements (org_id, performed_at desc);
create index stock_movements_source_idx on public.stock_movements (source_doc_type, source_doc_id);
create index stock_movements_warehouse_idx on public.stock_movements (warehouse_id);
create index stock_movements_location_idx on public.stock_movements (location_id);
create index stock_movements_lot_idx on public.stock_movements (lot_id) where lot_id is not null;
create unique index stock_movements_idem_uidx on public.stock_movements (org_id, idempotency_key)
  where idempotency_key is not null;
create unique index stock_movements_reverses_uidx on public.stock_movements (reverses_movement_id)
  where reverses_movement_id is not null;

create trigger stock_movements_immutable before update or delete on public.stock_movements
  for each row execute function private.prevent_mutation();

-- Projection: quantity per variant / location / lot.
create table public.stock_levels (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  variant_id uuid not null references public.product_variants (id) on delete restrict,
  warehouse_id uuid not null references public.warehouses (id) on delete restrict,
  location_id uuid not null references public.locations (id) on delete restrict,
  lot_id uuid references public.lots (id) on delete restrict,
  lot_key uuid generated always as (coalesce(lot_id, '00000000-0000-0000-0000-000000000000'::uuid)) stored,
  on_hand numeric(18, 4) not null default 0,
  reserved numeric(18, 4) not null default 0,
  available numeric(18, 4) generated always as (on_hand - reserved) stored,
  last_movement_at timestamptz,
  version bigint not null default 0,
  unique (org_id, variant_id, location_id, lot_key)
);
create index stock_levels_org_wh_idx on public.stock_levels (org_id, warehouse_id);
create index stock_levels_variant_idx on public.stock_levels (variant_id);
create index stock_levels_nonpositive_idx on public.stock_levels (org_id) where available <= 0;

-- Projection: valuation per variant / warehouse.
create table public.stock_costs (
  org_id uuid not null references public.organizations (id) on delete cascade,
  variant_id uuid not null references public.product_variants (id) on delete restrict,
  warehouse_id uuid not null references public.warehouses (id) on delete restrict,
  qty numeric(18, 4) not null default 0,
  avg_cost numeric(18, 6) not null default 0,
  updated_at timestamptz not null default now(),
  primary key (org_id, variant_id, warehouse_id)
);
create index stock_costs_warehouse_idx on public.stock_costs (warehouse_id);

-- FIFO layers (maintained only when organizations.settings.valuation_method = 'fifo').
create table public.cost_layers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  variant_id uuid not null references public.product_variants (id) on delete restrict,
  warehouse_id uuid not null references public.warehouses (id) on delete restrict,
  receipt_movement_id uuid not null references public.stock_movements (id) on delete restrict,
  original_qty numeric(18, 4) not null check (original_qty > 0),
  remaining_qty numeric(18, 4) not null check (remaining_qty >= 0),
  unit_cost numeric(18, 6) not null,
  received_at timestamptz not null
);
create index cost_layers_open_idx on public.cost_layers (org_id, variant_id, warehouse_id, received_at)
  where remaining_qty > 0;
create index cost_layers_movement_idx on public.cost_layers (receipt_movement_id);

-- ---------------------------------------------------------------------------
-- Documents
-- ---------------------------------------------------------------------------
create table public.stock_documents (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  kind public.stock_doc_kind not null,
  number text not null,
  warehouse_id uuid not null references public.warehouses (id) on delete restrict,
  reason_code text,
  note text,
  idempotency_key text,
  posted_by uuid references auth.users (id) on delete set null,
  posted_at timestamptz not null default now(),
  unique (org_id, number)
);
create unique index stock_documents_idem_uidx on public.stock_documents (org_id, idempotency_key)
  where idempotency_key is not null;
create index stock_documents_org_time_idx on public.stock_documents (org_id, posted_at desc);
create index stock_documents_warehouse_idx on public.stock_documents (warehouse_id);

create table public.stock_document_lines (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  document_id uuid not null references public.stock_documents (id) on delete cascade,
  line_no int not null,
  variant_id uuid not null references public.product_variants (id) on delete restrict,
  location_id uuid not null references public.locations (id) on delete restrict,
  lot_id uuid references public.lots (id) on delete restrict,
  serial_nos text[],
  qty numeric(18, 4) not null,
  unit_cost numeric(18, 6) not null default 0,
  total_cost numeric(18, 4) not null default 0,
  unique (document_id, line_no)
);
create index stock_document_lines_doc_idx on public.stock_document_lines (document_id);

create table public.stock_transfers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  number text not null,
  from_warehouse_id uuid not null references public.warehouses (id) on delete restrict,
  to_warehouse_id uuid not null references public.warehouses (id) on delete restrict,
  status public.transfer_status not null default 'draft',
  note text,
  idempotency_key text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  dispatched_at timestamptz,
  received_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (org_id, number)
);
create unique index stock_transfers_idem_uidx on public.stock_transfers (org_id, idempotency_key)
  where idempotency_key is not null;
create index stock_transfers_org_idx on public.stock_transfers (org_id, created_at desc);

create table public.stock_transfer_lines (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  transfer_id uuid not null references public.stock_transfers (id) on delete cascade,
  line_no int not null,
  variant_id uuid not null references public.product_variants (id) on delete restrict,
  from_location_id uuid not null references public.locations (id) on delete restrict,
  to_location_id uuid not null references public.locations (id) on delete restrict,
  lot_id uuid references public.lots (id) on delete restrict,
  serial_nos text[],
  qty numeric(18, 4) not null check (qty > 0),
  unit_cost numeric(18, 6),
  unique (transfer_id, line_no)
);
create index stock_transfer_lines_transfer_idx on public.stock_transfer_lines (transfer_id);

create table public.stock_counts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  number text not null,
  warehouse_id uuid not null references public.warehouses (id) on delete restrict,
  status public.count_status not null default 'counting',
  scope jsonb not null default '{}'::jsonb,
  note text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  posted_at timestamptz,
  posted_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (org_id, number)
);
create index stock_counts_org_idx on public.stock_counts (org_id, created_at desc);

create table public.stock_count_lines (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  count_id uuid not null references public.stock_counts (id) on delete cascade,
  variant_id uuid not null references public.product_variants (id) on delete restrict,
  location_id uuid not null references public.locations (id) on delete restrict,
  lot_id uuid references public.lots (id) on delete restrict,
  lot_key uuid generated always as (coalesce(lot_id, '00000000-0000-0000-0000-000000000000'::uuid)) stored,
  snapshot_qty numeric(18, 4) not null default 0,
  counted_qty numeric(18, 4) check (counted_qty is null or counted_qty >= 0),
  posted_variance numeric(18, 4),
  counted_by uuid references auth.users (id) on delete set null,
  counted_at timestamptz,
  unique (count_id, variant_id, location_id, lot_key)
);
create index stock_count_lines_count_idx on public.stock_count_lines (count_id);

-- ---------------------------------------------------------------------------
-- Reorder alerts
-- ---------------------------------------------------------------------------
create table public.reorder_alerts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  variant_id uuid not null references public.product_variants (id) on delete cascade,
  warehouse_id uuid not null references public.warehouses (id) on delete cascade,
  available numeric(18, 4) not null,
  reorder_point numeric(18, 4) not null,
  triggered_at timestamptz not null default now(),
  resolved_at timestamptz
);
create unique index reorder_alerts_open_uidx on public.reorder_alerts (variant_id, warehouse_id)
  where resolved_at is null;
create index reorder_alerts_org_idx on public.reorder_alerts (org_id, triggered_at desc);

-- ---------------------------------------------------------------------------
-- Document sequences for stock receipts / issues
-- ---------------------------------------------------------------------------
insert into public.document_sequences (org_id, doc_type, prefix)
select o.id, s.doc_type, s.prefix
from public.organizations o
cross join (values ('stock_receipt', 'GIR'), ('stock_issue', 'CIK')) as s (doc_type, prefix)
on conflict (org_id, doc_type) do nothing;

create or replace function private.seed_stock_sequences()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.document_sequences (org_id, doc_type, prefix) values
    (new.id, 'stock_receipt', 'GIR'),
    (new.id, 'stock_issue', 'CIK')
  on conflict (org_id, doc_type) do nothing;
  return new;
end;
$$;
create trigger organizations_seed_stock_sequences after insert on public.organizations
  for each row execute function private.seed_stock_sequences();

-- ---------------------------------------------------------------------------
-- Core: apply one movement (lock, validate, value, project, append)
-- ---------------------------------------------------------------------------
create or replace function private.apply_movement(
  p_org uuid,
  p_type public.movement_type,
  p_variant uuid,
  p_location uuid,
  p_lot uuid,
  p_serial uuid,
  p_qty numeric,
  p_unit_cost numeric,
  p_doc_type text,
  p_doc_id uuid,
  p_line_id uuid,
  p_reason text,
  p_note text,
  p_idem text,
  p_reverses uuid default null,
  p_layer_hint uuid default null
)
returns public.stock_movements
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_wh uuid;
  v_ptype public.product_type;
  v_settings jsonb;
  v_currency char(3);
  v_allow_negative boolean;
  v_fifo boolean;
  v_level public.stock_levels;
  v_cost public.stock_costs;
  v_unit numeric;
  v_need numeric;
  v_take numeric;
  v_value numeric;
  v_layer record;
  v_new_qty numeric;
  v_new_avg numeric;
  v_mov public.stock_movements;
begin
  if p_qty is null or p_qty = 0 then
    raise exception 'Quantity must not be zero' using errcode = '22023';
  end if;

  select l.warehouse_id into v_wh
  from public.locations l
  where l.id = p_location and l.org_id = p_org and l.archived_at is null;
  if not found then
    raise exception 'Location not found' using errcode = 'P0002';
  end if;

  select p.type into v_ptype
  from public.product_variants v
  join public.products p on p.id = v.product_id
  where v.id = p_variant and v.org_id = p_org;
  if not found then
    raise exception 'Variant not found' using errcode = 'P0002';
  end if;
  if v_ptype in ('service', 'kit') then
    raise exception 'Product is not stockable' using errcode = 'ST002';
  end if;

  if p_lot is not null and not exists (
    select 1 from public.lots where id = p_lot and org_id = p_org and variant_id = p_variant
  ) then
    raise exception 'Lot does not belong to variant' using errcode = 'ST002';
  end if;

  select o.settings, o.base_currency into v_settings, v_currency
  from public.organizations o where o.id = p_org;
  v_allow_negative := coalesce((v_settings ->> 'allow_negative_stock')::boolean, false);
  v_fifo := coalesce(v_settings ->> 'valuation_method', 'weighted_average') = 'fifo';

  -- Lock order everywhere: level row, then cost row, then FIFO layers.
  insert into public.stock_levels (org_id, variant_id, warehouse_id, location_id, lot_id)
  values (p_org, p_variant, v_wh, p_location, p_lot)
  on conflict (org_id, variant_id, location_id, lot_key) do nothing;

  select * into v_level from public.stock_levels
  where org_id = p_org and variant_id = p_variant and location_id = p_location
    and lot_key = coalesce(p_lot, '00000000-0000-0000-0000-000000000000'::uuid)
  for update;

  insert into public.stock_costs (org_id, variant_id, warehouse_id)
  values (p_org, p_variant, v_wh)
  on conflict (org_id, variant_id, warehouse_id) do nothing;

  select * into v_cost from public.stock_costs
  where org_id = p_org and variant_id = p_variant and warehouse_id = v_wh
  for update;

  v_new_qty := v_cost.qty + p_qty;

  if p_qty < 0 then
    if not v_allow_negative and v_level.on_hand + p_qty < 0 then
      raise exception 'Insufficient stock'
        using errcode = 'ST001',
              detail = format('available=%s requested=%s', v_level.on_hand, -p_qty);
    end if;

    if v_fifo then
      v_need := -p_qty;
      v_value := 0;
      for v_layer in
        select id, remaining_qty, unit_cost from public.cost_layers
        where org_id = p_org and variant_id = p_variant and warehouse_id = v_wh and remaining_qty > 0
        order by (receipt_movement_id is not distinct from p_layer_hint) desc, received_at, id
        for update
      loop
        v_take := least(v_need, v_layer.remaining_qty);
        update public.cost_layers set remaining_qty = remaining_qty - v_take where id = v_layer.id;
        v_value := v_value + v_take * v_layer.unit_cost;
        v_need := v_need - v_take;
        exit when v_need <= 0;
      end loop;
      if v_need > 0 then
        -- Only reachable with negative stock allowed: value the shortfall at current average.
        v_value := v_value + v_need * coalesce(p_unit_cost, v_cost.avg_cost);
      end if;
      v_unit := v_value / (-p_qty);
    else
      v_unit := coalesce(p_unit_cost, v_cost.avg_cost);
    end if;

    if v_new_qty > 0 then
      v_new_avg := greatest(v_cost.qty * v_cost.avg_cost + p_qty * v_unit, 0) / v_new_qty;
    else
      v_new_avg := v_cost.avg_cost;
    end if;
  else
    v_unit := coalesce(p_unit_cost, nullif(v_cost.avg_cost, 0), 0);
    if v_unit < 0 then
      raise exception 'Unit cost must not be negative' using errcode = '22023';
    end if;
    if v_cost.qty <= 0 then
      v_new_avg := v_unit;
    else
      v_new_avg := (v_cost.qty * v_cost.avg_cost + p_qty * v_unit) / v_new_qty;
    end if;
  end if;

  update public.stock_levels
     set on_hand = on_hand + p_qty, last_movement_at = now(), version = version + 1
   where id = v_level.id;

  update public.stock_costs
     set qty = v_new_qty, avg_cost = round(v_new_avg, 6), updated_at = now()
   where org_id = p_org and variant_id = p_variant and warehouse_id = v_wh;

  insert into public.stock_movements (
    org_id, movement_type, variant_id, warehouse_id, location_id, lot_id, serial_id, qty,
    unit_cost, total_cost, currency, source_doc_type, source_doc_id, source_line_id,
    reason_code, note, reverses_movement_id, idempotency_key, performed_by
  ) values (
    p_org, p_type, p_variant, v_wh, p_location, p_lot, p_serial, p_qty,
    round(v_unit, 6), round(p_qty * v_unit, 4), v_currency, p_doc_type, p_doc_id, p_line_id,
    p_reason, p_note, p_reverses, p_idem, (select auth.uid())
  )
  returning * into v_mov;

  if p_qty > 0 and v_fifo then
    insert into public.cost_layers (
      org_id, variant_id, warehouse_id, receipt_movement_id, original_qty, remaining_qty, unit_cost, received_at
    ) values (p_org, p_variant, v_wh, v_mov.id, p_qty, p_qty, round(v_unit, 6), v_mov.performed_at);
  end if;

  if p_serial is not null then
    update public.serials
       set status = case
             when p_qty > 0 then 'in_stock'::public.serial_status
             when p_type = 'transfer_out' then 'in_transit'::public.serial_status
             when p_type in ('issue', 'return_out') then 'shipped'::public.serial_status
             else 'scrapped'::public.serial_status
           end,
           location_id = case when p_qty > 0 then p_location else location_id end,
           lot_id = coalesce(p_lot, lot_id),
           updated_at = now()
     where id = p_serial;
  end if;

  return v_mov;
end;
$$;

-- ---------------------------------------------------------------------------
-- Line helpers: lot / serial resolution according to product tracking
-- ---------------------------------------------------------------------------
create or replace function private.resolve_lot(
  p_org uuid, p_variant uuid, p_line jsonb, p_inbound boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tracking public.tracking_type;
  v_expiry_required boolean;
  v_lot uuid := nullif(p_line ->> 'lot_id', '')::uuid;
  v_lot_no text := nullif(btrim(p_line ->> 'lot_no'), '');
  v_expiry date := nullif(p_line ->> 'expiry_date', '')::date;
begin
  select p.tracking, p.track_expiry into v_tracking, v_expiry_required
  from public.product_variants v join public.products p on p.id = v.product_id
  where v.id = p_variant and v.org_id = p_org;

  if v_lot is null and v_lot_no is not null then
    select id into v_lot from public.lots
    where org_id = p_org and variant_id = p_variant and lot_no = v_lot_no;
    if v_lot is null then
      if not p_inbound then
        raise exception 'Unknown lot %', v_lot_no using errcode = 'ST002';
      end if;
      if v_expiry_required and v_expiry is null then
        raise exception 'Expiry date required for new lot' using errcode = 'ST002';
      end if;
      insert into public.lots (org_id, variant_id, lot_no, expiry_date, mfg_date)
      values (p_org, p_variant, v_lot_no, v_expiry, nullif(p_line ->> 'mfg_date', '')::date)
      returning id into v_lot;
    end if;
  end if;

  if v_tracking = 'lot' and v_lot is null then
    raise exception 'Lot required' using errcode = 'ST002';
  end if;
  return v_lot;
end;
$$;

-- Applies one document line. Serial-tracked lines become one movement per serial.
-- Returns the total cost of the line (signed like p_qty).
create or replace function private.post_line(
  p_org uuid,
  p_type public.movement_type,
  p_variant uuid,
  p_location uuid,
  p_lot uuid,
  p_serial_nos text[],
  p_qty numeric,
  p_unit_cost numeric,
  p_doc_type text,
  p_doc_id uuid,
  p_line_id uuid,
  p_reason text,
  p_note text,
  p_idem text
)
returns numeric
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tracking public.tracking_type;
  v_serial_no text;
  v_serial public.serials;
  v_total numeric := 0;
  v_mov public.stock_movements;
  v_sign int := sign(p_qty);
begin
  select p.tracking into v_tracking
  from public.product_variants v join public.products p on p.id = v.product_id
  where v.id = p_variant and v.org_id = p_org;

  if v_tracking <> 'serial' then
    v_mov := private.apply_movement(p_org, p_type, p_variant, p_location, p_lot, null, p_qty, p_unit_cost,
                                    p_doc_type, p_doc_id, p_line_id, p_reason, p_note, p_idem);
    return v_mov.total_cost;
  end if;

  if p_serial_nos is null or cardinality(p_serial_nos) <> abs(p_qty)
     or (select count(distinct s) from unnest(p_serial_nos) s) <> cardinality(p_serial_nos) then
    raise exception 'Serial numbers must match quantity' using errcode = 'ST002';
  end if;

  foreach v_serial_no in array (select array_agg(s order by s) from unnest(p_serial_nos) s) loop
    v_serial_no := btrim(v_serial_no);
    select * into v_serial from public.serials
    where org_id = p_org and variant_id = p_variant and serial_no = v_serial_no
    for update;

    if v_sign > 0 then
      if found and v_serial.status = 'in_stock' then
        raise exception 'Serial % already in stock', v_serial_no using errcode = 'ST002';
      end if;
      if not found then
        insert into public.serials (org_id, variant_id, serial_no, status, location_id, lot_id)
        values (p_org, p_variant, v_serial_no, 'in_stock', p_location, p_lot)
        returning * into v_serial;
      end if;
    else
      if not found or v_serial.status <> 'in_stock' or v_serial.location_id <> p_location then
        raise exception 'Serial % not in stock at location', v_serial_no using errcode = 'ST002';
      end if;
    end if;

    v_mov := private.apply_movement(p_org, p_type, p_variant, p_location, p_lot, v_serial.id, v_sign, p_unit_cost,
                                    p_doc_type, p_doc_id, p_line_id, p_reason, p_note,
                                    p_idem || ':' || v_serial_no);
    v_total := v_total + v_mov.total_cost;
  end loop;
  return v_total;
end;
$$;

create or replace function private.assert_stock_access(p_org uuid, p_warehouse uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_branch uuid;
begin
  if not private.has_perm(p_org, 'stock.write') then
    raise exception 'Forbidden' using errcode = '42501';
  end if;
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

create or replace function private.assert_location_in_warehouse(p_location uuid, p_warehouse uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.locations
    where id = p_location and warehouse_id = p_warehouse and archived_at is null
  ) then
    raise exception 'Location not in warehouse' using errcode = 'ST002';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Public RPC: post a stock document (receipt / issue / adjustment / opening)
--   p = { org_id, warehouse_id, kind, reason_code?, note?, idempotency_key?,
--         lines: [{ variant_id, location_id, qty, mode?: 'delta'|'set', unit_cost?,
--                   lot_id? | lot_no?, expiry_date?, mfg_date?, serial_nos? }] }
--   receipt/opening: qty > 0 · issue: qty > 0 (taken out) · adjustment: delta (signed) or set (target).
-- ---------------------------------------------------------------------------
create or replace function public.stock_post_document(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := (p ->> 'org_id')::uuid;
  v_wh uuid := (p ->> 'warehouse_id')::uuid;
  v_kind public.stock_doc_kind := (p ->> 'kind')::public.stock_doc_kind;
  v_idem text := nullif(p ->> 'idempotency_key', '');
  v_doc public.stock_documents;
  v_line record;
  v_variant uuid;
  v_location uuid;
  v_lot uuid;
  v_qty numeric;
  v_on_hand numeric;
  v_type public.movement_type;
  v_serials text[];
  v_total numeric;
  v_line_id uuid;
  v_count int := 0;
begin
  perform private.assert_stock_access(v_org, v_wh);

  if v_idem is not null then
    select * into v_doc from public.stock_documents where org_id = v_org and idempotency_key = v_idem;
    if found then
      return v_doc.id;
    end if;
  end if;

  if jsonb_typeof(p -> 'lines') <> 'array' or jsonb_array_length(p -> 'lines') = 0 then
    raise exception 'Lines required' using errcode = '22023';
  end if;

  v_type := case v_kind
    when 'receipt' then 'receipt'::public.movement_type
    when 'issue' then 'issue'::public.movement_type
    when 'opening' then 'opening'::public.movement_type
    else 'adjustment'::public.movement_type
  end;

  insert into public.stock_documents (org_id, kind, number, warehouse_id, reason_code, note, idempotency_key, posted_by)
  values (
    v_org, v_kind,
    public.next_document_number(v_org, case v_kind
      when 'receipt' then 'stock_receipt'
      when 'issue' then 'stock_issue'
      else 'adjustment' end),
    v_wh, nullif(p ->> 'reason_code', ''), nullif(p ->> 'note', ''), v_idem, (select auth.uid())
  )
  returning * into v_doc;

  -- Deterministic order (variant, location) keeps lock acquisition deadlock-free.
  for v_line in
    select value as l, ordinality as n
    from jsonb_array_elements(p -> 'lines') with ordinality
    order by value ->> 'variant_id', value ->> 'location_id', ordinality
  loop
    v_variant := (v_line.l ->> 'variant_id')::uuid;
    v_location := (v_line.l ->> 'location_id')::uuid;
    v_qty := (v_line.l ->> 'qty')::numeric;
    perform private.assert_location_in_warehouse(v_location, v_wh);
    v_lot := private.resolve_lot(v_org, v_variant, v_line.l, v_kind <> 'issue' and coalesce(v_qty, 0) >= 0);
    v_serials := case when jsonb_typeof(v_line.l -> 'serial_nos') = 'array'
                      then array(select jsonb_array_elements_text(v_line.l -> 'serial_nos')) end;

    if v_kind in ('receipt', 'opening', 'issue') then
      if v_qty is null or v_qty <= 0 then
        raise exception 'Quantity must be positive' using errcode = '22023';
      end if;
      if v_kind = 'issue' then v_qty := -v_qty; end if;
    elsif coalesce(v_line.l ->> 'mode', 'delta') = 'set' then
      if v_qty is null or v_qty < 0 then
        raise exception 'Target quantity must not be negative' using errcode = '22023';
      end if;
      select coalesce(sum(on_hand), 0) into v_on_hand from public.stock_levels
      where org_id = v_org and variant_id = v_variant and location_id = v_location
        and lot_key = coalesce(v_lot, '00000000-0000-0000-0000-000000000000'::uuid);
      v_qty := v_qty - v_on_hand;
    end if;

    continue when v_qty is null or v_qty = 0;

    v_line_id := gen_random_uuid();
    v_total := private.post_line(
      v_org, v_type, v_variant, v_location, v_lot, v_serials, v_qty,
      nullif(v_line.l ->> 'unit_cost', '')::numeric,
      'stock_document', v_doc.id, v_line_id, v_doc.reason_code, v_doc.note,
      v_doc.id::text || ':' || v_line.n
    );

    insert into public.stock_document_lines (
      id, org_id, document_id, line_no, variant_id, location_id, lot_id, serial_nos, qty, unit_cost, total_cost
    ) values (
      v_line_id, v_org, v_doc.id, v_line.n, v_variant, v_location, v_lot, v_serials, v_qty,
      round(v_total / v_qty, 6), round(v_total, 4)
    );
    v_count := v_count + 1;
  end loop;

  if v_count = 0 then
    raise exception 'Nothing to post' using errcode = '22023';
  end if;
  return v_doc.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Public RPC: reverse a single movement (never edits; appends a reversal)
-- ---------------------------------------------------------------------------
create or replace function public.stock_reverse_movement(p_movement_id uuid, p_reason text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_orig public.stock_movements;
  v_mov public.stock_movements;
begin
  select * into v_orig from public.stock_movements where id = p_movement_id;
  if not found then
    raise exception 'Movement not found' using errcode = 'P0002';
  end if;
  perform private.assert_stock_access(v_orig.org_id, v_orig.warehouse_id);

  if v_orig.movement_type in ('reversal', 'transfer_out', 'transfer_in') then
    raise exception 'Movement cannot be reversed' using errcode = 'ST003';
  end if;
  if exists (select 1 from public.stock_movements where reverses_movement_id = p_movement_id) then
    raise exception 'Movement already reversed' using errcode = 'ST003';
  end if;
  if v_orig.serial_id is not null and v_orig.qty > 0 and exists (
    select 1 from public.serials where id = v_orig.serial_id and (status <> 'in_stock' or location_id <> v_orig.location_id)
  ) then
    raise exception 'Serial no longer at location' using errcode = 'ST003';
  end if;

  v_mov := private.apply_movement(
    v_orig.org_id, 'reversal', v_orig.variant_id, v_orig.location_id, v_orig.lot_id, v_orig.serial_id,
    -v_orig.qty, v_orig.unit_cost, v_orig.source_doc_type, v_orig.source_doc_id, v_orig.source_line_id,
    'reversal', nullif(btrim(coalesce(p_reason, '')), ''), 'reverse:' || v_orig.id::text,
    v_orig.id, case when v_orig.qty > 0 then v_orig.id end
  );
  return v_mov.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Transfers
--   create: p = { org_id, from_warehouse_id, to_warehouse_id, note?, idempotency_key?,
--                 lines: [{ variant_id, from_location_id, to_location_id, qty, lot_id?|lot_no?, serial_nos? }] }
--   dispatch: transfer_out at source (cost captured on the line) → in_transit
--   receive:  transfer_in at destination at the captured cost → received
-- ---------------------------------------------------------------------------
create or replace function public.stock_transfer_create(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := (p ->> 'org_id')::uuid;
  v_from uuid := (p ->> 'from_warehouse_id')::uuid;
  v_to uuid := (p ->> 'to_warehouse_id')::uuid;
  v_idem text := nullif(p ->> 'idempotency_key', '');
  v_tr public.stock_transfers;
  v_line record;
  v_variant uuid;
  v_lot uuid;
begin
  perform private.assert_stock_access(v_org, v_from);
  perform private.assert_stock_access(v_org, v_to);

  if v_idem is not null then
    select * into v_tr from public.stock_transfers where org_id = v_org and idempotency_key = v_idem;
    if found then return v_tr.id; end if;
  end if;
  if jsonb_typeof(p -> 'lines') <> 'array' or jsonb_array_length(p -> 'lines') = 0 then
    raise exception 'Lines required' using errcode = '22023';
  end if;

  insert into public.stock_transfers (org_id, number, from_warehouse_id, to_warehouse_id, note, idempotency_key, created_by)
  values (v_org, public.next_document_number(v_org, 'transfer'), v_from, v_to,
          nullif(p ->> 'note', ''), v_idem, (select auth.uid()))
  returning * into v_tr;

  for v_line in select value as l, ordinality as n from jsonb_array_elements(p -> 'lines') with ordinality loop
    v_variant := (v_line.l ->> 'variant_id')::uuid;
    perform private.assert_location_in_warehouse((v_line.l ->> 'from_location_id')::uuid, v_from);
    perform private.assert_location_in_warehouse((v_line.l ->> 'to_location_id')::uuid, v_to);
    if (v_line.l ->> 'from_location_id') = (v_line.l ->> 'to_location_id') then
      raise exception 'Source and destination are the same' using errcode = '22023';
    end if;
    v_lot := private.resolve_lot(v_org, v_variant, v_line.l, false);
    insert into public.stock_transfer_lines (
      org_id, transfer_id, line_no, variant_id, from_location_id, to_location_id, lot_id, serial_nos, qty
    ) values (
      v_org, v_tr.id, v_line.n, v_variant, (v_line.l ->> 'from_location_id')::uuid,
      (v_line.l ->> 'to_location_id')::uuid, v_lot,
      case when jsonb_typeof(v_line.l -> 'serial_nos') = 'array'
           then array(select jsonb_array_elements_text(v_line.l -> 'serial_nos')) end,
      (v_line.l ->> 'qty')::numeric
    );
  end loop;
  return v_tr.id;
end;
$$;

create or replace function public.stock_transfer_dispatch(p_transfer_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tr public.stock_transfers;
  v_line public.stock_transfer_lines;
  v_total numeric;
begin
  select * into v_tr from public.stock_transfers where id = p_transfer_id for update;
  if not found then raise exception 'Transfer not found' using errcode = 'P0002'; end if;
  perform private.assert_stock_access(v_tr.org_id, v_tr.from_warehouse_id);
  if v_tr.status <> 'draft' then
    raise exception 'Transfer is not a draft' using errcode = 'ST003';
  end if;

  for v_line in
    select * from public.stock_transfer_lines where transfer_id = v_tr.id
    order by variant_id, from_location_id, line_no
  loop
    v_total := private.post_line(
      v_tr.org_id, 'transfer_out', v_line.variant_id, v_line.from_location_id, v_line.lot_id,
      v_line.serial_nos, -v_line.qty, null, 'stock_transfer', v_tr.id, v_line.id, 'transfer', v_tr.note,
      v_tr.id::text || ':out:' || v_line.line_no
    );
    update public.stock_transfer_lines set unit_cost = round(v_total / -v_line.qty, 6) where id = v_line.id;
  end loop;

  update public.stock_transfers set status = 'in_transit', dispatched_at = now(), updated_at = now()
  where id = v_tr.id;
end;
$$;

create or replace function public.stock_transfer_receive(p_transfer_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tr public.stock_transfers;
  v_line public.stock_transfer_lines;
begin
  select * into v_tr from public.stock_transfers where id = p_transfer_id for update;
  if not found then raise exception 'Transfer not found' using errcode = 'P0002'; end if;
  perform private.assert_stock_access(v_tr.org_id, v_tr.to_warehouse_id);
  if v_tr.status <> 'in_transit' then
    raise exception 'Transfer is not in transit' using errcode = 'ST003';
  end if;

  for v_line in
    select * from public.stock_transfer_lines where transfer_id = v_tr.id
    order by variant_id, to_location_id, line_no
  loop
    perform private.post_line(
      v_tr.org_id, 'transfer_in', v_line.variant_id, v_line.to_location_id, v_line.lot_id,
      v_line.serial_nos, v_line.qty, v_line.unit_cost, 'stock_transfer', v_tr.id, v_line.id, 'transfer', v_tr.note,
      v_tr.id::text || ':in:' || v_line.line_no
    );
  end loop;

  update public.stock_transfers set status = 'received', received_at = now(), updated_at = now()
  where id = v_tr.id;
end;
$$;

create or replace function public.stock_transfer_cancel(p_transfer_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tr public.stock_transfers;
begin
  select * into v_tr from public.stock_transfers where id = p_transfer_id for update;
  if not found then raise exception 'Transfer not found' using errcode = 'P0002'; end if;
  perform private.assert_stock_access(v_tr.org_id, v_tr.from_warehouse_id);
  if v_tr.status <> 'draft' then
    raise exception 'Only draft transfers can be cancelled' using errcode = 'ST003';
  end if;
  update public.stock_transfers set status = 'cancelled', updated_at = now() where id = v_tr.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Counts
--   create: snapshot current levels of a warehouse (optionally one location subtree / category)
--   lines: counted_qty is entered by clients (column-level update grant)
--   post:  variance = counted - current on_hand → 'count' movements
-- ---------------------------------------------------------------------------
create or replace function public.stock_count_create(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := (p ->> 'org_id')::uuid;
  v_wh uuid := (p ->> 'warehouse_id')::uuid;
  v_location uuid := nullif(p ->> 'location_id', '')::uuid;
  v_category uuid := nullif(p ->> 'category_id', '')::uuid;
  v_count public.stock_counts;
begin
  perform private.assert_stock_access(v_org, v_wh);
  if v_location is not null then
    perform private.assert_location_in_warehouse(v_location, v_wh);
  end if;

  insert into public.stock_counts (org_id, number, warehouse_id, scope, note, created_by)
  values (
    v_org, public.next_document_number(v_org, 'stock_count'), v_wh,
    jsonb_strip_nulls(jsonb_build_object('location_id', v_location, 'category_id', v_category)),
    nullif(p ->> 'note', ''), (select auth.uid())
  )
  returning * into v_count;

  insert into public.stock_count_lines (org_id, count_id, variant_id, location_id, lot_id, snapshot_qty)
  select v_org, v_count.id, sl.variant_id, sl.location_id, sl.lot_id, sl.on_hand
  from public.stock_levels sl
  join public.product_variants v on v.id = sl.variant_id
  join public.products pr on pr.id = v.product_id
  where sl.org_id = v_org and sl.warehouse_id = v_wh
    and (sl.on_hand <> 0)
    and (v_location is null or sl.location_id in (
      with recursive sub as (
        select id from public.locations where id = v_location
        union all
        select l.id from public.locations l join sub on l.parent_id = sub.id
      ) select id from sub))
    and (v_category is null or pr.category_id in (
      with recursive sub as (
        select id from public.categories where id = v_category
        union all
        select c.id from public.categories c join sub on c.parent_id = sub.id
      ) select id from sub));

  return v_count.id;
end;
$$;

-- Adds an item found during counting that was not in the snapshot.
create or replace function public.stock_count_add_line(p_count_id uuid, p_line jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count public.stock_counts;
  v_variant uuid := (p_line ->> 'variant_id')::uuid;
  v_location uuid := (p_line ->> 'location_id')::uuid;
  v_lot uuid;
  v_id uuid;
begin
  select * into v_count from public.stock_counts where id = p_count_id;
  if not found then raise exception 'Count not found' using errcode = 'P0002'; end if;
  perform private.assert_stock_access(v_count.org_id, v_count.warehouse_id);
  if v_count.status <> 'counting' then
    raise exception 'Count is closed' using errcode = 'ST003';
  end if;
  perform private.assert_location_in_warehouse(v_location, v_count.warehouse_id);
  if not exists (select 1 from public.product_variants where id = v_variant and org_id = v_count.org_id) then
    raise exception 'Variant not found' using errcode = 'P0002';
  end if;
  v_lot := private.resolve_lot(v_count.org_id, v_variant, p_line, true);

  insert into public.stock_count_lines (org_id, count_id, variant_id, location_id, lot_id, snapshot_qty, counted_qty, counted_by, counted_at)
  values (
    v_count.org_id, v_count.id, v_variant, v_location, v_lot,
    coalesce((select on_hand from public.stock_levels
              where org_id = v_count.org_id and variant_id = v_variant and location_id = v_location
                and lot_key = coalesce(v_lot, '00000000-0000-0000-0000-000000000000'::uuid)), 0),
    nullif(p_line ->> 'counted_qty', '')::numeric,
    (select auth.uid()), case when p_line ? 'counted_qty' then now() end
  )
  on conflict (count_id, variant_id, location_id, lot_key) do update
    set counted_qty = coalesce(excluded.counted_qty, public.stock_count_lines.counted_qty)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.stock_count_post(p_count_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count public.stock_counts;
  v_line public.stock_count_lines;
  v_on_hand numeric;
  v_delta numeric;
begin
  select * into v_count from public.stock_counts where id = p_count_id for update;
  if not found then raise exception 'Count not found' using errcode = 'P0002'; end if;
  perform private.assert_stock_access(v_count.org_id, v_count.warehouse_id);
  if v_count.status <> 'counting' then
    raise exception 'Count is closed' using errcode = 'ST003';
  end if;

  for v_line in
    select * from public.stock_count_lines
    where count_id = v_count.id and counted_qty is not null
    order by variant_id, location_id, lot_key
  loop
    select coalesce(on_hand, 0) into v_on_hand from public.stock_levels
    where org_id = v_count.org_id and variant_id = v_line.variant_id and location_id = v_line.location_id
      and lot_key = v_line.lot_key;
    v_delta := v_line.counted_qty - coalesce(v_on_hand, 0);

    if v_delta <> 0 then
      perform private.apply_movement(
        v_count.org_id, 'count', v_line.variant_id, v_line.location_id, v_line.lot_id, null, v_delta, null,
        'stock_count', v_count.id, v_line.id, 'count', v_count.note, v_count.id::text || ':' || v_line.id::text
      );
    end if;
    update public.stock_count_lines set posted_variance = v_delta where id = v_line.id;
  end loop;

  update public.stock_counts
     set status = 'posted', posted_at = now(), posted_by = (select auth.uid()), updated_at = now()
   where id = v_count.id;
end;
$$;

create or replace function public.stock_count_cancel(p_count_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count public.stock_counts;
begin
  select * into v_count from public.stock_counts where id = p_count_id for update;
  if not found then raise exception 'Count not found' using errcode = 'P0002'; end if;
  perform private.assert_stock_access(v_count.org_id, v_count.warehouse_id);
  if v_count.status <> 'counting' then
    raise exception 'Count is closed' using errcode = 'ST003';
  end if;
  update public.stock_counts set status = 'cancelled', updated_at = now() where id = v_count.id;
end;
$$;

-- Count line edits: only counted_qty, only while counting; stamps who/when.
create or replace function private.count_line_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select status from public.stock_counts where id = new.count_id) <> 'counting' then
    raise exception 'Count is closed' using errcode = 'ST003';
  end if;
  if new.counted_qty is distinct from old.counted_qty then
    new.counted_by := (select auth.uid());
    new.counted_at := now();
  end if;
  return new;
end;
$$;
create trigger stock_count_lines_guard before update on public.stock_count_lines
  for each row execute function private.count_line_guard();

-- ---------------------------------------------------------------------------
-- Reorder alerts: evaluated per variant/warehouse whenever a level changes
-- ---------------------------------------------------------------------------
create or replace function private.evaluate_reorder()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_point numeric;
  v_available numeric;
begin
  select reorder_point into v_point from public.product_variants where id = new.variant_id;
  if coalesce(v_point, 0) <= 0 then
    update public.reorder_alerts set resolved_at = now()
    where variant_id = new.variant_id and warehouse_id = new.warehouse_id and resolved_at is null;
    return new;
  end if;

  select coalesce(sum(available), 0) into v_available from public.stock_levels
  where variant_id = new.variant_id and warehouse_id = new.warehouse_id;

  if v_available <= v_point then
    insert into public.reorder_alerts (org_id, variant_id, warehouse_id, available, reorder_point)
    values (new.org_id, new.variant_id, new.warehouse_id, v_available, v_point)
    on conflict (variant_id, warehouse_id) where resolved_at is null
    do update set available = excluded.available, reorder_point = excluded.reorder_point;
  else
    update public.reorder_alerts set resolved_at = now(), available = v_available
    where variant_id = new.variant_id and warehouse_id = new.warehouse_id and resolved_at is null;
  end if;
  return new;
end;
$$;
create trigger stock_levels_reorder after insert or update of on_hand, reserved on public.stock_levels
  for each row execute function private.evaluate_reorder();

-- ---------------------------------------------------------------------------
-- Read views (security_invoker → RLS of underlying tables applies)
-- ---------------------------------------------------------------------------
create view public.v_stock_on_hand with (security_invoker = on) as
select
  sl.id, sl.org_id, sl.variant_id, v.product_id, sl.warehouse_id, sl.location_id, sl.lot_id,
  p.name as product_name, v.sku, v.name as variant_name, v.option_values,
  w.code as warehouse_code, w.name as warehouse_name,
  l.code as location_code, lt.lot_no, lt.expiry_date,
  u.code as uom_code, p.category_id, p.tracking,
  sl.on_hand, sl.reserved, sl.available, sl.last_movement_at,
  coalesce(sc.avg_cost, 0) as avg_cost,
  round(sl.on_hand * coalesce(sc.avg_cost, 0), 4) as stock_value,
  v.reorder_point
from public.stock_levels sl
join public.product_variants v on v.id = sl.variant_id
join public.products p on p.id = v.product_id
join public.warehouses w on w.id = sl.warehouse_id
join public.locations l on l.id = sl.location_id
join public.uoms u on u.id = p.base_uom_id
left join public.lots lt on lt.id = sl.lot_id
left join public.stock_costs sc
  on sc.org_id = sl.org_id and sc.variant_id = sl.variant_id and sc.warehouse_id = sl.warehouse_id;

create view public.v_stock_by_variant with (security_invoker = on) as
select
  sl.org_id, sl.variant_id, v.product_id, sl.warehouse_id,
  p.name as product_name, v.sku, v.name as variant_name, v.option_values,
  w.code as warehouse_code, w.name as warehouse_name, u.code as uom_code, p.category_id,
  sum(sl.on_hand) as on_hand, sum(sl.reserved) as reserved, sum(sl.available) as available,
  max(sl.last_movement_at) as last_movement_at,
  coalesce(max(sc.avg_cost), 0) as avg_cost,
  round(sum(sl.on_hand) * coalesce(max(sc.avg_cost), 0), 4) as stock_value,
  v.reorder_point,
  (v.reorder_point > 0 and sum(sl.available) <= v.reorder_point) as is_low
from public.stock_levels sl
join public.product_variants v on v.id = sl.variant_id
join public.products p on p.id = v.product_id
join public.warehouses w on w.id = sl.warehouse_id
join public.uoms u on u.id = p.base_uom_id
left join public.stock_costs sc
  on sc.org_id = sl.org_id and sc.variant_id = sl.variant_id and sc.warehouse_id = sl.warehouse_id
group by sl.org_id, sl.variant_id, v.product_id, sl.warehouse_id, p.name, v.sku, v.name, v.option_values,
         w.code, w.name, u.code, p.category_id, v.reorder_point;

create view public.v_stock_movements with (security_invoker = on) as
select
  m.*, p.name as product_name, v.sku, v.name as variant_name, v.option_values,
  w.code as warehouse_code, l.code as location_code, lt.lot_no, s.serial_no,
  pf.full_name as performed_by_name,
  coalesce(d.number, t.number, c.number) as source_number,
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
left join public.stock_counts c on m.source_doc_type = 'stock_count' and c.id = m.source_doc_id;

-- ---------------------------------------------------------------------------
-- RLS: reads scoped to org (+ branch via warehouse); writes only through RPCs
-- ---------------------------------------------------------------------------
alter table public.lots enable row level security;
alter table public.serials enable row level security;
alter table public.stock_movements enable row level security;
alter table public.stock_levels enable row level security;
alter table public.stock_costs enable row level security;
alter table public.cost_layers enable row level security;
alter table public.stock_documents enable row level security;
alter table public.stock_document_lines enable row level security;
alter table public.stock_transfers enable row level security;
alter table public.stock_transfer_lines enable row level security;
alter table public.stock_counts enable row level security;
alter table public.stock_count_lines enable row level security;
alter table public.reorder_alerts enable row level security;

-- Org-scoped tables.
do $$
declare
  t text;
begin
  foreach t in array array['lots', 'serials', 'stock_transfers', 'stock_transfer_lines'] loop
    execute format(
      'create policy %1$s_select on public.%1$s for select to authenticated
         using ((select private.has_perm(org_id, ''stock.read'')))', t);
  end loop;
end;
$$;

-- Warehouse/branch-scoped tables (the warehouses policy enforces branch access).
create policy stock_movements_select on public.stock_movements for select to authenticated
  using ((select private.has_perm(org_id, 'stock.read'))
         and exists (select 1 from public.warehouses w where w.id = stock_movements.warehouse_id));
create policy stock_levels_select on public.stock_levels for select to authenticated
  using ((select private.has_perm(org_id, 'stock.read'))
         and exists (select 1 from public.warehouses w where w.id = stock_levels.warehouse_id));
create policy stock_costs_select on public.stock_costs for select to authenticated
  using ((select private.has_perm(org_id, 'stock.read'))
         and exists (select 1 from public.warehouses w where w.id = stock_costs.warehouse_id));
create policy cost_layers_select on public.cost_layers for select to authenticated
  using ((select private.has_perm(org_id, 'stock.read'))
         and exists (select 1 from public.warehouses w where w.id = cost_layers.warehouse_id));
create policy stock_documents_select on public.stock_documents for select to authenticated
  using ((select private.has_perm(org_id, 'stock.read'))
         and exists (select 1 from public.warehouses w where w.id = stock_documents.warehouse_id));
create policy stock_document_lines_select on public.stock_document_lines for select to authenticated
  using (exists (select 1 from public.stock_documents d where d.id = stock_document_lines.document_id));
create policy stock_counts_select on public.stock_counts for select to authenticated
  using ((select private.has_perm(org_id, 'stock.read'))
         and exists (select 1 from public.warehouses w where w.id = stock_counts.warehouse_id));
create policy stock_count_lines_select on public.stock_count_lines for select to authenticated
  using (exists (select 1 from public.stock_counts c where c.id = stock_count_lines.count_id));
create policy stock_count_lines_update on public.stock_count_lines for update to authenticated
  using ((select private.has_perm(org_id, 'stock.write'))
         and exists (select 1 from public.stock_counts c where c.id = stock_count_lines.count_id))
  with check ((select private.has_perm(org_id, 'stock.write')));
create policy reorder_alerts_select on public.reorder_alerts for select to authenticated
  using ((select private.has_perm(org_id, 'stock.read'))
         and exists (select 1 from public.warehouses w where w.id = reorder_alerts.warehouse_id));

-- Belt and braces: no direct writes on ledger/projections/documents.
revoke insert, update, delete, truncate on
  public.lots, public.serials, public.stock_movements, public.stock_levels, public.stock_costs,
  public.cost_layers, public.stock_documents, public.stock_document_lines, public.stock_transfers,
  public.stock_transfer_lines, public.stock_counts, public.stock_count_lines, public.reorder_alerts
  from anon, authenticated;
revoke all on
  public.lots, public.serials, public.stock_movements, public.stock_levels, public.stock_costs,
  public.cost_layers, public.stock_documents, public.stock_document_lines, public.stock_transfers,
  public.stock_transfer_lines, public.stock_counts, public.stock_count_lines, public.reorder_alerts,
  public.v_stock_on_hand, public.v_stock_by_variant, public.v_stock_movements
  from anon;
grant update (counted_qty) on public.stock_count_lines to authenticated;

-- Audit trail for documents (movements are their own audit trail).
create trigger stock_documents_audit after insert or update or delete on public.stock_documents
  for each row execute function private.audit_row();
create trigger stock_transfers_audit after insert or update or delete on public.stock_transfers
  for each row execute function private.audit_row();
create trigger stock_counts_audit after insert or update or delete on public.stock_counts
  for each row execute function private.audit_row();
create trigger serials_updated_at before update on public.serials
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Function privileges
-- ---------------------------------------------------------------------------
revoke execute on function
  public.stock_post_document(jsonb),
  public.stock_reverse_movement(uuid, text),
  public.stock_transfer_create(jsonb),
  public.stock_transfer_dispatch(uuid),
  public.stock_transfer_receive(uuid),
  public.stock_transfer_cancel(uuid),
  public.stock_count_create(jsonb),
  public.stock_count_add_line(uuid, jsonb),
  public.stock_count_post(uuid),
  public.stock_count_cancel(uuid)
  from public, anon;
grant execute on function
  public.stock_post_document(jsonb),
  public.stock_reverse_movement(uuid, text),
  public.stock_transfer_create(jsonb),
  public.stock_transfer_dispatch(uuid),
  public.stock_transfer_receive(uuid),
  public.stock_transfer_cancel(uuid),
  public.stock_count_create(jsonb),
  public.stock_count_add_line(uuid, jsonb),
  public.stock_count_post(uuid),
  public.stock_count_cancel(uuid)
  to authenticated;

-- Internal ledger functions are never callable by clients (private schema is not exposed,
-- but the earlier blanket grant on private functions is narrowed here).
revoke execute on function
  private.apply_movement(uuid, public.movement_type, uuid, uuid, uuid, uuid, numeric, numeric, text, uuid, uuid, text, text, text, uuid, uuid),
  private.post_line(uuid, public.movement_type, uuid, uuid, uuid, text[], numeric, numeric, text, uuid, uuid, text, text, text),
  private.resolve_lot(uuid, uuid, jsonb, boolean)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.stock_levels, public.reorder_alerts;
  end if;
end;
$$;
