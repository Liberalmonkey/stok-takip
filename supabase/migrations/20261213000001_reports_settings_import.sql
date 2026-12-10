-- Phase 6: reports, organization settings, bulk import.
-- Reports are SECURITY INVOKER (RLS applies) and return nothing without reports.read.
-- Settings and imports are SECURITY DEFINER with explicit permission checks.

-- ---------------------------------------------------------------------------
-- Sales lines: shipments minus customer returns, revenue in base currency.
-- Revenue = SO line net (after discount, before tax) per unit × qty × exchange rate.
-- Cost = cost recorded on the shipment line; restocked returns give it back, scrapped returns do not.
-- ---------------------------------------------------------------------------
create view public.v_sales_lines with (security_invoker = on) as
select
  sh.org_id, sh.posted_at as at, 'shipment'::text as source, sh.id as doc_id, sh.number as doc_number,
  so.customer_id as partner_id, shl.variant_id, sh.warehouse_id,
  shl.qty,
  round(sol.line_net / nullif(sol.qty, 0) * shl.qty * so.exchange_rate, 4) as revenue,
  coalesce(shl.total_cost, 0) as cost
from public.shipment_lines shl
join public.shipments sh on sh.id = shl.shipment_id
join public.sales_order_lines sol on sol.id = shl.so_line_id
join public.sales_orders so on so.id = sol.so_id
union all
select
  r.org_id, r.posted_at, 'return', r.id, r.number,
  r.partner_id, rl.variant_id, r.warehouse_id,
  -rl.qty,
  -round(sol.line_net / nullif(sol.qty, 0) * rl.qty * so.exchange_rate, 4),
  -case when rl.disposition = 'restock' then coalesce(rl.total_cost, 0) else 0 end
from public.return_lines rl
join public.returns r on r.id = rl.return_id
join public.sales_order_lines sol on sol.id = rl.so_line_id
join public.sales_orders so on so.id = sol.so_id
where r.direction = 'customer';

-- [from, to) bounds of a local-date range in the organization's time zone.
create or replace function private.org_range(p_org uuid, p_from date, p_to date)
returns table (f timestamptz, t timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select (p_from::timestamp at time zone o.timezone), ((p_to + 1)::timestamp at time zone o.timezone)
  from public.organizations o
  where o.id = p_org;
$$;
revoke execute on function private.org_range(uuid, date, date) from public, anon;
grant execute on function private.org_range(uuid, date, date) to authenticated;

-- ---------------------------------------------------------------------------
-- Dead stock: on hand > 0 and no outbound movement (nor any receipt) for p_days.
-- ---------------------------------------------------------------------------
create or replace function public.report_dead_stock(p_org uuid, p_days int default 90)
returns table (
  variant_id uuid, product_name text, sku text, variant_name text,
  warehouse_id uuid, warehouse_code text, uom_code text,
  on_hand numeric, stock_value numeric, last_out_at timestamptz, last_in_at timestamptz, idle_days int
)
language sql
stable
security invoker
set search_path = ''
as $$
  select s.variant_id, s.product_name, s.sku, s.variant_name, s.warehouse_id, s.warehouse_code, s.uom_code,
         s.on_hand, s.stock_value, mo.last_out, mi.last_in,
         (current_date - coalesce(mo.last_out, mi.last_in, s.last_movement_at)::date)::int
  from public.v_stock_by_variant s
  left join lateral (
    select max(m.performed_at) as last_out from public.stock_movements m
    where m.org_id = s.org_id and m.variant_id = s.variant_id and m.warehouse_id = s.warehouse_id
      and m.movement_type in ('issue', 'production_consume', 'return_out')
  ) mo on true
  left join lateral (
    select max(m.performed_at) as last_in from public.stock_movements m
    where m.org_id = s.org_id and m.variant_id = s.variant_id and m.warehouse_id = s.warehouse_id
      and m.qty > 0 and m.movement_type in ('opening', 'receipt', 'production_output')
  ) mi on true
  where s.org_id = p_org
    and (select private.has_perm(p_org, 'reports.read'))
    and s.on_hand > 0
    and coalesce(mo.last_out, mi.last_in, s.last_movement_at) < now() - make_interval(days => greatest(p_days, 1))
  order by s.stock_value desc;
$$;

-- ---------------------------------------------------------------------------
-- Margin per variant over a period (shipments minus customer returns).
-- ---------------------------------------------------------------------------
create or replace function public.report_margin(p_org uuid, p_from date, p_to date)
returns table (
  variant_id uuid, product_name text, sku text, variant_name text,
  qty numeric, revenue numeric, cost numeric, margin numeric, margin_pct numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  select l.variant_id, p.name, v.sku, v.name,
         sum(l.qty), sum(l.revenue), sum(l.cost), sum(l.revenue) - sum(l.cost),
         case when sum(l.revenue) <> 0 then round((sum(l.revenue) - sum(l.cost)) / sum(l.revenue) * 100, 2) end
  from public.v_sales_lines l
  cross join private.org_range(p_org, p_from, p_to) r
  join public.product_variants v on v.id = l.variant_id
  join public.products p on p.id = v.product_id
  where l.org_id = p_org and l.at >= r.f and l.at < r.t
    and (select private.has_perm(p_org, 'reports.read'))
  group by l.variant_id, p.name, v.sku, v.name
  order by sum(l.revenue) desc;
$$;

-- Daily revenue / cost series (every day in range, zeros included).
create or replace function public.report_sales_series(p_org uuid, p_from date, p_to date)
returns table (day date, revenue numeric, cost numeric)
language sql
stable
security invoker
set search_path = ''
as $$
  with tz as (select o.timezone from public.organizations o where o.id = p_org),
  agg as (
    select (l.at at time zone (select timezone from tz))::date as day, sum(l.revenue) as revenue, sum(l.cost) as cost
    from public.v_sales_lines l
    cross join private.org_range(p_org, p_from, p_to) r
    where l.org_id = p_org and l.at >= r.f and l.at < r.t
    group by 1
  )
  select d::date, coalesce(a.revenue, 0), coalesce(a.cost, 0)
  from generate_series(p_from, least(p_to, p_from + 366), interval '1 day') d
  left join agg a on a.day = d::date
  where (select private.has_perm(p_org, 'reports.read'))
  order by 1;
$$;

-- ---------------------------------------------------------------------------
-- Turnover: COGS in period / current stock value; days of cover from average daily outflow.
-- ---------------------------------------------------------------------------
create or replace function public.report_turnover(p_org uuid, p_from date, p_to date)
returns table (
  variant_id uuid, product_name text, sku text, variant_name text, uom_code text,
  on_hand numeric, stock_value numeric, out_qty numeric, cogs numeric, turnover numeric, days_of_cover numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  with s as (
    select sv.variant_id, max(sv.product_name) as product_name, max(sv.sku) as sku, max(sv.variant_name) as variant_name,
           max(sv.uom_code) as uom_code, sum(sv.on_hand) as on_hand, sum(sv.stock_value) as stock_value
    from public.v_stock_by_variant sv
    where sv.org_id = p_org
    group by sv.variant_id
  ),
  o as (
    select m.variant_id, sum(-m.qty) as out_qty, sum(-m.total_cost) as cogs
    from public.stock_movements m
    cross join private.org_range(p_org, p_from, p_to) r
    where m.org_id = p_org and m.movement_type in ('issue', 'production_consume')
      and m.performed_at >= r.f and m.performed_at < r.t
    group by m.variant_id
  )
  select s.variant_id, s.product_name, s.sku, s.variant_name, s.uom_code, s.on_hand, s.stock_value,
         coalesce(o.out_qty, 0), coalesce(o.cogs, 0),
         case when s.stock_value > 0 then round(coalesce(o.cogs, 0) / s.stock_value, 2) end,
         case when coalesce(o.out_qty, 0) > 0
              then round(s.on_hand / (o.out_qty / greatest(p_to - p_from + 1, 1)), 1) end
  from s
  left join o on o.variant_id = s.variant_id
  where (select private.has_perm(p_org, 'reports.read'))
    and (s.on_hand <> 0 or o.out_qty is not null)
  order by coalesce(o.cogs, 0) desc, s.stock_value desc;
$$;

-- Stock valuation grouped by warehouse and category.
create or replace function public.report_valuation(p_org uuid)
returns table (
  warehouse_id uuid, warehouse_code text, warehouse_name text,
  category_id uuid, category_name text, items bigint, qty numeric, value numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  select s.warehouse_id, s.warehouse_code, s.warehouse_name, s.category_id, c.name,
         count(*) filter (where s.on_hand <> 0), sum(s.on_hand), sum(s.stock_value)
  from public.v_stock_by_variant s
  left join public.categories c on c.id = s.category_id
  where s.org_id = p_org and (select private.has_perm(p_org, 'reports.read'))
  group by s.warehouse_id, s.warehouse_code, s.warehouse_name, s.category_id, c.name
  having sum(s.on_hand) <> 0
  order by sum(s.stock_value) desc;
$$;

-- ---------------------------------------------------------------------------
-- Dashboard KPIs for a period.
-- ---------------------------------------------------------------------------
create or replace function public.report_kpis(p_org uuid, p_from date, p_to date)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with r as (select * from private.org_range(p_org, p_from, p_to)),
  sales as (
    select coalesce(sum(l.revenue), 0) as revenue, coalesce(sum(l.cost), 0) as cost
    from public.v_sales_lines l, r
    where l.org_id = p_org and l.at >= r.f and l.at < r.t
  ),
  bal as (
    select coalesce(sum(b.receivable), 0) as receivable, coalesce(sum(b.payable), 0) as payable,
           coalesce(sum(b.overdue_receivable), 0) as overdue_receivable
    from public.v_partner_balances b where b.org_id = p_org
  ),
  stock as (
    select coalesce(sum(s.stock_value), 0) as stock_value, count(*) filter (where s.is_low) as low_stock
    from public.v_stock_by_variant s where s.org_id = p_org
  )
  select case when not (select private.has_perm(p_org, 'reports.read')) then null else jsonb_build_object(
    'stock_value', stock.stock_value,
    'low_stock', stock.low_stock,
    'open_alerts', (select count(*) from public.reorder_alerts a where a.org_id = p_org and a.resolved_at is null),
    'dead_stock_value', (select coalesce(sum(d.stock_value), 0) from public.report_dead_stock(p_org, 90) d),
    'open_po', (select count(*) from public.purchase_orders po where po.org_id = p_org and po.status in ('ordered', 'partial')),
    'open_so', (select count(*) from public.sales_orders so where so.org_id = p_org and so.status in ('confirmed', 'partial')),
    'receivable', bal.receivable,
    'payable', bal.payable,
    'overdue_receivable', bal.overdue_receivable,
    'revenue', sales.revenue,
    'cost', sales.cost,
    'margin', sales.revenue - sales.cost
  ) end
  from sales, bal, stock;
$$;

revoke execute on function public.report_dead_stock(uuid, int) from public, anon;
revoke execute on function public.report_margin(uuid, date, date) from public, anon;
revoke execute on function public.report_sales_series(uuid, date, date) from public, anon;
revoke execute on function public.report_turnover(uuid, date, date) from public, anon;
revoke execute on function public.report_valuation(uuid) from public, anon;
revoke execute on function public.report_kpis(uuid, date, date) from public, anon;
grant execute on function public.report_dead_stock(uuid, int) to authenticated;
grant execute on function public.report_margin(uuid, date, date) to authenticated;
grant execute on function public.report_sales_series(uuid, date, date) to authenticated;
grant execute on function public.report_turnover(uuid, date, date) to authenticated;
grant execute on function public.report_valuation(uuid) to authenticated;
grant execute on function public.report_kpis(uuid, date, date) to authenticated;
revoke all on public.v_sales_lines from public, anon;
grant select on public.v_sales_lines to authenticated;

-- ---------------------------------------------------------------------------
-- Organization settings.
--   p = { name?, timezone?, industry_preset?, apply_preset?: bool,
--         features?: {key: bool}, allow_negative_stock?: bool, valuation_method?: 'weighted_average'|'fifo' }
-- ---------------------------------------------------------------------------
create or replace function public.org_update_settings(p_org uuid, p jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org public.organizations;
  v_settings jsonb;
  v_features jsonb;
  v_key text;
  v_preset public.industry_preset;
  v_keys text[] := array['variants', 'multi_warehouse', 'bins', 'lots', 'serials', 'expiry', 'bom',
                         'purchasing', 'sales', 'returns_rma', 'invoicing', 'price_lists', 'client_owned_stock'];
begin
  if not private.has_perm(p_org, 'settings.manage') then
    raise exception 'Permission denied' using errcode = '42501';
  end if;
  select * into v_org from public.organizations where id = p_org for update;
  if not found then
    raise exception 'Organization not found' using errcode = 'P0002';
  end if;
  v_settings := coalesce(v_org.settings, '{}'::jsonb);
  v_features := coalesce(v_settings -> 'features', '{}'::jsonb);
  v_preset := v_org.industry_preset;

  if nullif(p ->> 'industry_preset', '') is not null then
    v_preset := (p ->> 'industry_preset')::public.industry_preset;
    if coalesce((p ->> 'apply_preset')::boolean, false) then
      v_features := private.industry_features(v_preset);
    end if;
  end if;

  if p ? 'features' then
    if jsonb_typeof(p -> 'features') <> 'object' then
      raise exception 'Invalid features' using errcode = '22023';
    end if;
    for v_key in select jsonb_object_keys(p -> 'features') loop
      if not (v_key = any (v_keys)) or jsonb_typeof(p -> 'features' -> v_key) <> 'boolean' then
        raise exception 'Invalid feature: %', v_key using errcode = '22023';
      end if;
      v_features := v_features || jsonb_build_object(v_key, p -> 'features' -> v_key);
    end loop;
  end if;

  -- Tracking modules cannot be hidden while active products still use them.
  if coalesce((v_features ->> 'lots')::boolean, false) = false
     and exists (select 1 from public.products where org_id = p_org and archived_at is null and tracking = 'lot') then
    raise exception 'Feature in use: lots' using errcode = 'ST003';
  end if;
  if coalesce((v_features ->> 'serials')::boolean, false) = false
     and exists (select 1 from public.products where org_id = p_org and archived_at is null and tracking = 'serial') then
    raise exception 'Feature in use: serials' using errcode = 'ST003';
  end if;
  if coalesce((v_features ->> 'expiry')::boolean, false) = false
     and exists (select 1 from public.products where org_id = p_org and archived_at is null and track_expiry) then
    raise exception 'Feature in use: expiry' using errcode = 'ST003';
  end if;
  v_settings := jsonb_set(v_settings, '{features}', v_features);

  if p ? 'allow_negative_stock' then
    if jsonb_typeof(p -> 'allow_negative_stock') <> 'boolean' then
      raise exception 'Invalid allow_negative_stock' using errcode = '22023';
    end if;
    v_settings := jsonb_set(v_settings, '{allow_negative_stock}', p -> 'allow_negative_stock');
  end if;

  if p ? 'valuation_method' then
    if p ->> 'valuation_method' not in ('weighted_average', 'fifo') then
      raise exception 'Invalid valuation method' using errcode = '22023';
    end if;
    if p ->> 'valuation_method' is distinct from coalesce(v_settings ->> 'valuation_method', 'weighted_average')
       and exists (select 1 from public.stock_movements where org_id = p_org) then
      raise exception 'Valuation method cannot change after stock movements' using errcode = 'ST003';
    end if;
    v_settings := jsonb_set(v_settings, '{valuation_method}', to_jsonb(p ->> 'valuation_method'));
  end if;

  if nullif(p ->> 'timezone', '') is not null
     and not exists (select 1 from pg_catalog.pg_timezone_names where name = p ->> 'timezone') then
    raise exception 'Invalid timezone' using errcode = '22023';
  end if;

  update public.organizations
     set settings = v_settings,
         industry_preset = v_preset,
         name = coalesce(nullif(btrim(p ->> 'name'), ''), name),
         timezone = coalesce(nullif(p ->> 'timezone', ''), timezone)
   where id = p_org;
end;
$$;
revoke execute on function public.org_update_settings(uuid, jsonb) from public, anon;
grant execute on function public.org_update_settings(uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Bulk import helpers.
-- Rows arrive already normalized by the client (numbers as JSON numbers, booleans as JSON booleans).
-- Every import validates all rows first; any error → nothing is written.
-- Result: { ok, dry_run, created, updated, errors: [{ row, field, code }] } (row = 1-based array index).
-- ---------------------------------------------------------------------------
create or replace function private.import_err(p_errs jsonb, p_row int, p_field text, p_code text)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select p_errs || jsonb_build_array(jsonb_build_object('row', p_row, 'field', p_field, 'code', p_code));
$$;

-- Value is absent/null, or a JSON number >= p_min.
create or replace function private.import_num_ok(p_val jsonb, p_min numeric default 0)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_val is null or jsonb_typeof(p_val) = 'null'
      or (jsonb_typeof(p_val) = 'number' and (p_val #>> '{}')::numeric >= p_min);
$$;

-- Find or create a category path "Parent > Child".
create or replace function private.ensure_category(p_org uuid, p_path text)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_parent uuid;
  v_id uuid;
  v_part text;
begin
  foreach v_part in array regexp_split_to_array(p_path, '\s*>\s*') loop
    v_part := btrim(v_part);
    continue when v_part = '';
    select id into v_id from public.categories
     where org_id = p_org and parent_id is not distinct from v_parent and lower(name) = lower(v_part)
     limit 1;
    if v_id is null then
      insert into public.categories (org_id, parent_id, name) values (p_org, v_parent, left(v_part, 120))
      returning id into v_id;
    end if;
    v_parent := v_id;
    v_id := null;
  end loop;
  return v_parent;
end;
$$;

create or replace function private.ensure_brand(p_org uuid, p_name text)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select id into v_id from public.brands where org_id = p_org and lower(name) = lower(btrim(p_name));
  if v_id is null then
    insert into public.brands (org_id, name) values (p_org, left(btrim(p_name), 120)) returning id into v_id;
  end if;
  return v_id;
end;
$$;

revoke execute on function private.import_err(jsonb, int, text, text) from public, anon, authenticated;
revoke execute on function private.import_num_ok(jsonb, numeric) from public, anon, authenticated;
revoke execute on function private.ensure_category(uuid, text) from public, anon, authenticated;
revoke execute on function private.ensure_brand(uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Products: one row = one SKU. New SKU → product + default variant (+ barcode). Existing SKU → update.
--   row = { sku, name?, category?, brand?, uom?, barcode?, cost_price?, sale_price?, reorder_point?,
--           reorder_qty?, tax_rate?, type?, tracking?, track_expiry?, description? }
-- ---------------------------------------------------------------------------
create or replace function public.import_products(p_org uuid, p_rows jsonb, p_dry_run boolean default true)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_errs jsonb := '[]'::jsonb;
  v_row jsonb;
  v_i int := 0;
  v_sku text;
  v_seen text[] := '{}';
  v_variant public.product_variants;
  v_uom uuid;
  v_default_uom uuid;
  v_tax uuid;
  v_barcode text;
  v_owner uuid;
  v_product uuid;
  v_new_variant uuid;
  v_created int := 0;
  v_updated int := 0;
begin
  if not private.has_perm(p_org, 'catalog.write') then
    raise exception 'Permission denied' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 or jsonb_array_length(p_rows) > 5000 then
    raise exception 'Rows must be an array of 1..5000' using errcode = '22023';
  end if;

  select id into v_default_uom from public.uoms
   where org_id = p_org and archived_at is null order by (upper(code) = 'ADET') desc, created_at limit 1;

  -- Pass 1: validate.
  for v_row in select value from jsonb_array_elements(p_rows) loop
    v_i := v_i + 1;
    v_sku := btrim(coalesce(v_row ->> 'sku', ''));
    if v_sku = '' or char_length(v_sku) > 64 then
      v_errs := private.import_err(v_errs, v_i, 'sku', 'required');
      continue;
    end if;
    if lower(v_sku) = any (v_seen) then
      v_errs := private.import_err(v_errs, v_i, 'sku', 'duplicate_in_file');
    end if;
    v_seen := v_seen || lower(v_sku);

    select * into v_variant from public.product_variants where org_id = p_org and lower(sku) = lower(v_sku);
    if not found then
      if btrim(coalesce(v_row ->> 'name', '')) = '' then
        v_errs := private.import_err(v_errs, v_i, 'name', 'required');
      end if;
      if nullif(btrim(v_row ->> 'uom'), '') is null and v_default_uom is null then
        v_errs := private.import_err(v_errs, v_i, 'uom', 'required');
      end if;
    end if;
    if char_length(coalesce(v_row ->> 'name', '')) > 200 then
      v_errs := private.import_err(v_errs, v_i, 'name', 'too_long');
    end if;
    if nullif(btrim(v_row ->> 'uom'), '') is not null
       and not exists (select 1 from public.uoms where org_id = p_org and upper(code) = upper(btrim(v_row ->> 'uom'))) then
      v_errs := private.import_err(v_errs, v_i, 'uom', 'unknown_uom');
    end if;
    if not private.import_num_ok(v_row -> 'tax_rate') or (
         jsonb_typeof(v_row -> 'tax_rate') = 'number'
         and not exists (select 1 from public.tax_rates where org_id = p_org and archived_at is null
                          and rate = (v_row ->> 'tax_rate')::numeric)) then
      v_errs := private.import_err(v_errs, v_i, 'tax_rate', 'unknown_tax_rate');
    end if;
    if not private.import_num_ok(v_row -> 'cost_price') then
      v_errs := private.import_err(v_errs, v_i, 'cost_price', 'invalid_number');
    end if;
    if not private.import_num_ok(v_row -> 'sale_price') then
      v_errs := private.import_err(v_errs, v_i, 'sale_price', 'invalid_number');
    end if;
    if not private.import_num_ok(v_row -> 'reorder_point') then
      v_errs := private.import_err(v_errs, v_i, 'reorder_point', 'invalid_number');
    end if;
    if not private.import_num_ok(v_row -> 'reorder_qty') then
      v_errs := private.import_err(v_errs, v_i, 'reorder_qty', 'invalid_number');
    end if;
    if coalesce(nullif(v_row ->> 'type', ''), 'stocked') not in ('stocked', 'consumable', 'service', 'kit') then
      v_errs := private.import_err(v_errs, v_i, 'type', 'invalid_value');
    end if;
    if coalesce(nullif(v_row ->> 'tracking', ''), 'none') not in ('none', 'lot', 'serial') then
      v_errs := private.import_err(v_errs, v_i, 'tracking', 'invalid_value');
    end if;
    if v_row ? 'track_expiry' and jsonb_typeof(v_row -> 'track_expiry') not in ('boolean', 'null') then
      v_errs := private.import_err(v_errs, v_i, 'track_expiry', 'invalid_value');
    end if;
    v_barcode := nullif(btrim(v_row ->> 'barcode'), '');
    if v_barcode is not null then
      select variant_id into v_owner from public.product_barcodes where org_id = p_org and barcode = v_barcode;
      if v_owner is not null and v_owner is distinct from v_variant.id then
        v_errs := private.import_err(v_errs, v_i, 'barcode', 'barcode_taken');
      end if;
      v_owner := null;
    end if;
    v_variant := null;
  end loop;

  if jsonb_array_length(v_errs) > 0 or p_dry_run then
    -- Counts for the preview.
    select count(*) filter (where v.id is null), count(*) filter (where v.id is not null)
      into v_created, v_updated
      from jsonb_array_elements(p_rows) e
      left join public.product_variants v on v.org_id = p_org and lower(v.sku) = lower(btrim(e.value ->> 'sku'));
    return jsonb_build_object('ok', jsonb_array_length(v_errs) = 0, 'dry_run', p_dry_run,
                              'created', v_created, 'updated', v_updated, 'errors', v_errs);
  end if;

  -- Pass 2: write.
  for v_row in select value from jsonb_array_elements(p_rows) loop
    v_sku := btrim(v_row ->> 'sku');
    v_uom := (select id from public.uoms where org_id = p_org and upper(code) = upper(btrim(v_row ->> 'uom')));
    v_tax := case when jsonb_typeof(v_row -> 'tax_rate') = 'number' then
               (select id from public.tax_rates where org_id = p_org and archived_at is null
                 and rate = (v_row ->> 'tax_rate')::numeric order by is_default desc limit 1) end;
    select * into v_variant from public.product_variants where org_id = p_org and lower(sku) = lower(v_sku);

    if not found then
      insert into public.products (org_id, name, description, type, category_id, brand_id, base_uom_id,
                                   tax_rate_id, tracking, track_expiry, created_by)
      values (
        p_org, btrim(v_row ->> 'name'), nullif(btrim(v_row ->> 'description'), ''),
        coalesce(nullif(v_row ->> 'type', ''), 'stocked')::public.product_type,
        case when nullif(btrim(v_row ->> 'category'), '') is not null then private.ensure_category(p_org, v_row ->> 'category') end,
        case when nullif(btrim(v_row ->> 'brand'), '') is not null then private.ensure_brand(p_org, v_row ->> 'brand') end,
        coalesce(v_uom, v_default_uom),
        coalesce(v_tax, (select id from public.tax_rates where org_id = p_org and is_default and archived_at is null limit 1)),
        coalesce(nullif(v_row ->> 'tracking', ''), 'none')::public.tracking_type,
        coalesce((v_row ->> 'track_expiry')::boolean, false),
        (select auth.uid())
      )
      returning id into v_product;
      insert into public.product_variants (org_id, product_id, sku, is_default, cost_price, sale_price, reorder_point, reorder_qty)
      values (p_org, v_product, v_sku, true,
              coalesce((v_row ->> 'cost_price')::numeric, 0), coalesce((v_row ->> 'sale_price')::numeric, 0),
              coalesce((v_row ->> 'reorder_point')::numeric, 0), coalesce((v_row ->> 'reorder_qty')::numeric, 0))
      returning id into v_new_variant;
      v_created := v_created + 1;
    else
      v_new_variant := v_variant.id;
      update public.products p
         set name = coalesce(nullif(btrim(v_row ->> 'name'), ''), p.name),
             description = coalesce(nullif(btrim(v_row ->> 'description'), ''), p.description),
             category_id = case when nullif(btrim(v_row ->> 'category'), '') is not null
                                then private.ensure_category(p_org, v_row ->> 'category') else p.category_id end,
             brand_id = case when nullif(btrim(v_row ->> 'brand'), '') is not null
                             then private.ensure_brand(p_org, v_row ->> 'brand') else p.brand_id end,
             tax_rate_id = coalesce(v_tax, p.tax_rate_id)
       where p.id = v_variant.product_id;
      update public.product_variants v
         set cost_price = coalesce((v_row ->> 'cost_price')::numeric, v.cost_price),
             sale_price = coalesce((v_row ->> 'sale_price')::numeric, v.sale_price),
             reorder_point = coalesce((v_row ->> 'reorder_point')::numeric, v.reorder_point),
             reorder_qty = coalesce((v_row ->> 'reorder_qty')::numeric, v.reorder_qty)
       where v.id = v_variant.id;
      v_updated := v_updated + 1;
    end if;

    v_barcode := nullif(btrim(v_row ->> 'barcode'), '');
    if v_barcode is not null then
      insert into public.product_barcodes (org_id, variant_id, barcode, symbology, is_primary)
      values (p_org, v_new_variant, v_barcode,
              case when v_barcode ~ '^\d{13}$' then 'ean13' when v_barcode ~ '^\d{8}$' then 'ean8'
                   when v_barcode ~ '^\d{12}$' then 'upca' else 'code128' end::public.barcode_symbology,
              not exists (select 1 from public.product_barcodes where variant_id = v_new_variant))
      on conflict (org_id, barcode) do nothing;
    end if;
  end loop;

  return jsonb_build_object('ok', true, 'dry_run', false, 'created', v_created, 'updated', v_updated, 'errors', '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Partners: match by code, else by tax number, else insert.
--   row = { code?, name, kind?, is_supplier?, is_customer?, tax_no?, tax_office?, email?, phone?,
--           contact_name?, address?, currency?, payment_terms_days?, credit_limit?, notes? }
-- ---------------------------------------------------------------------------
create or replace function public.import_partners(p_org uuid, p_rows jsonb, p_dry_run boolean default true)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_errs jsonb := '[]'::jsonb;
  v_row jsonb;
  v_i int := 0;
  v_id uuid;
  v_sup boolean;
  v_cus boolean;
  v_can_sup boolean := private.has_perm(p_org, 'purchasing.write');
  v_can_cus boolean := private.has_perm(p_org, 'sales.write');
  v_created int := 0;
  v_updated int := 0;
  v_codes text[] := '{}';
begin
  if not (v_can_sup or v_can_cus) then
    raise exception 'Permission denied' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 or jsonb_array_length(p_rows) > 5000 then
    raise exception 'Rows must be an array of 1..5000' using errcode = '22023';
  end if;

  for v_row in select value from jsonb_array_elements(p_rows) loop
    v_i := v_i + 1;
    v_sup := coalesce((v_row ->> 'is_supplier')::boolean, false);
    v_cus := coalesce((v_row ->> 'is_customer')::boolean, false);
    if btrim(coalesce(v_row ->> 'name', '')) = '' or char_length(v_row ->> 'name') > 200 then
      v_errs := private.import_err(v_errs, v_i, 'name', 'required');
    end if;
    if not (v_sup or v_cus) then
      v_errs := private.import_err(v_errs, v_i, 'role', 'required');
    end if;
    if (v_sup and not v_can_sup) or (v_cus and not v_can_cus) then
      v_errs := private.import_err(v_errs, v_i, 'role', 'not_permitted');
    end if;
    if coalesce(nullif(v_row ->> 'kind', ''), 'company') not in ('company', 'person') then
      v_errs := private.import_err(v_errs, v_i, 'kind', 'invalid_value');
    end if;
    if nullif(v_row ->> 'currency', '') is not null and v_row ->> 'currency' !~ '^[A-Z]{3}$' then
      v_errs := private.import_err(v_errs, v_i, 'currency', 'invalid_value');
    end if;
    if not private.import_num_ok(v_row -> 'payment_terms_days')
       or coalesce((v_row ->> 'payment_terms_days')::numeric, 0) > 365 then
      v_errs := private.import_err(v_errs, v_i, 'payment_terms_days', 'invalid_number');
    end if;
    if not private.import_num_ok(v_row -> 'credit_limit') then
      v_errs := private.import_err(v_errs, v_i, 'credit_limit', 'invalid_number');
    end if;
    if char_length(coalesce(v_row ->> 'tax_no', '')) > 20 then
      v_errs := private.import_err(v_errs, v_i, 'tax_no', 'too_long');
    end if;
    if char_length(coalesce(v_row ->> 'code', '')) > 32 then
      v_errs := private.import_err(v_errs, v_i, 'code', 'too_long');
    end if;
    if nullif(btrim(v_row ->> 'code'), '') is not null then
      if lower(btrim(v_row ->> 'code')) = any (v_codes) then
        v_errs := private.import_err(v_errs, v_i, 'code', 'duplicate_in_file');
      end if;
      v_codes := v_codes || lower(btrim(v_row ->> 'code'));
    end if;
  end loop;

  if jsonb_array_length(v_errs) > 0 or p_dry_run then
    select count(*) filter (where m.id is null), count(*) filter (where m.id is not null)
      into v_created, v_updated
      from jsonb_array_elements(p_rows) e
      left join lateral (
        select p.id from public.partners p
         where p.org_id = p_org and (
           (nullif(btrim(e.value ->> 'code'), '') is not null and p.code = btrim(e.value ->> 'code'))
           or (nullif(btrim(e.value ->> 'code'), '') is null and nullif(btrim(e.value ->> 'tax_no'), '') is not null
               and p.tax_no = btrim(e.value ->> 'tax_no')))
         limit 1) m on true;
    return jsonb_build_object('ok', jsonb_array_length(v_errs) = 0, 'dry_run', p_dry_run,
                              'created', v_created, 'updated', v_updated, 'errors', v_errs);
  end if;

  for v_row in select value from jsonb_array_elements(p_rows) loop
    v_id := null;
    if nullif(btrim(v_row ->> 'code'), '') is not null then
      select id into v_id from public.partners where org_id = p_org and code = btrim(v_row ->> 'code');
    elsif nullif(btrim(v_row ->> 'tax_no'), '') is not null then
      select id into v_id from public.partners where org_id = p_org and tax_no = btrim(v_row ->> 'tax_no') limit 1;
    end if;

    if v_id is null then
      insert into public.partners (org_id, code, kind, name, is_supplier, is_customer, tax_no, tax_office, email,
                                   phone, contact_name, address, currency, payment_terms_days, credit_limit, notes)
      values (
        p_org, nullif(btrim(v_row ->> 'code'), ''),
        coalesce(nullif(v_row ->> 'kind', ''), 'company')::public.partner_kind,
        btrim(v_row ->> 'name'),
        coalesce((v_row ->> 'is_supplier')::boolean, false), coalesce((v_row ->> 'is_customer')::boolean, false),
        nullif(btrim(v_row ->> 'tax_no'), ''), nullif(btrim(v_row ->> 'tax_office'), ''),
        nullif(btrim(v_row ->> 'email'), ''), nullif(btrim(v_row ->> 'phone'), ''),
        nullif(btrim(v_row ->> 'contact_name'), ''),
        case when nullif(btrim(v_row ->> 'address'), '') is not null
             then jsonb_build_object('billing', btrim(v_row ->> 'address')) else '{}'::jsonb end,
        coalesce(nullif(v_row ->> 'currency', ''), (select base_currency from public.organizations where id = p_org)),
        coalesce((v_row ->> 'payment_terms_days')::int, 0),
        (v_row ->> 'credit_limit')::numeric,
        nullif(btrim(v_row ->> 'notes'), '')
      );
      v_created := v_created + 1;
    else
      update public.partners p
         set name = btrim(v_row ->> 'name'),
             kind = coalesce(nullif(v_row ->> 'kind', ''), p.kind::text)::public.partner_kind,
             is_supplier = p.is_supplier or coalesce((v_row ->> 'is_supplier')::boolean, false),
             is_customer = p.is_customer or coalesce((v_row ->> 'is_customer')::boolean, false),
             tax_no = coalesce(nullif(btrim(v_row ->> 'tax_no'), ''), p.tax_no),
             tax_office = coalesce(nullif(btrim(v_row ->> 'tax_office'), ''), p.tax_office),
             email = coalesce(nullif(btrim(v_row ->> 'email'), ''), p.email),
             phone = coalesce(nullif(btrim(v_row ->> 'phone'), ''), p.phone),
             contact_name = coalesce(nullif(btrim(v_row ->> 'contact_name'), ''), p.contact_name),
             address = case when nullif(btrim(v_row ->> 'address'), '') is not null
                            then p.address || jsonb_build_object('billing', btrim(v_row ->> 'address')) else p.address end,
             currency = coalesce(nullif(v_row ->> 'currency', ''), p.currency),
             payment_terms_days = coalesce((v_row ->> 'payment_terms_days')::int, p.payment_terms_days),
             credit_limit = coalesce((v_row ->> 'credit_limit')::numeric, p.credit_limit),
             notes = coalesce(nullif(btrim(v_row ->> 'notes'), ''), p.notes),
             archived_at = null
       where p.id = v_id;
      v_updated := v_updated + 1;
    end if;
  end loop;

  return jsonb_build_object('ok', true, 'dry_run', false, 'created', v_created, 'updated', v_updated, 'errors', '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Opening stock: one "opening" stock document per warehouse, through stock_post_document.
--   row = { sku, warehouse, location?, qty, unit_cost?, lot_no?, expiry_date? }
-- Serial-tracked products are rejected (serials need per-unit entry in the stock screens).
-- ---------------------------------------------------------------------------
create or replace function public.import_opening_stock(p_org uuid, p_rows jsonb, p_dry_run boolean default true)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_errs jsonb := '[]'::jsonb;
  v_row jsonb;
  v_i int := 0;
  v_variant uuid;
  v_tracking public.tracking_type;
  v_wh uuid;
  v_loc uuid;
  v_lines jsonb := '{}'::jsonb;  -- warehouse_id -> [lines]
  v_key text;
  v_docs int := 0;
begin
  if not private.has_perm(p_org, 'stock.write') then
    raise exception 'Permission denied' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 or jsonb_array_length(p_rows) > 5000 then
    raise exception 'Rows must be an array of 1..5000' using errcode = '22023';
  end if;

  for v_row in select value from jsonb_array_elements(p_rows) loop
    v_i := v_i + 1;
    v_variant := null; v_wh := null; v_loc := null; v_tracking := null;

    select v.id, p.tracking into v_variant, v_tracking
      from public.product_variants v join public.products p on p.id = v.product_id
     where v.org_id = p_org and lower(v.sku) = lower(btrim(coalesce(v_row ->> 'sku', ''))) and p.type in ('stocked', 'consumable');
    if v_variant is null then
      v_errs := private.import_err(v_errs, v_i, 'sku', 'unknown_sku');
    elsif v_tracking = 'serial' then
      v_errs := private.import_err(v_errs, v_i, 'sku', 'serial_not_supported');
    elsif v_tracking = 'lot' and nullif(btrim(v_row ->> 'lot_no'), '') is null then
      v_errs := private.import_err(v_errs, v_i, 'lot_no', 'required');
    end if;

    select id into v_wh from public.warehouses
     where org_id = p_org and archived_at is null and upper(code) = upper(btrim(coalesce(v_row ->> 'warehouse', '')));
    if v_wh is null then
      v_errs := private.import_err(v_errs, v_i, 'warehouse', 'unknown_warehouse');
    elsif not private.can_branch(p_org, (select branch_id from public.warehouses where id = v_wh)) then
      v_errs := private.import_err(v_errs, v_i, 'warehouse', 'not_permitted');
    else
      if nullif(btrim(v_row ->> 'location'), '') is not null then
        select id into v_loc from public.locations
         where warehouse_id = v_wh and archived_at is null and upper(code) = upper(btrim(v_row ->> 'location'));
        if v_loc is null then
          v_errs := private.import_err(v_errs, v_i, 'location', 'unknown_location');
        end if;
      else
        select id into v_loc from public.locations
         where warehouse_id = v_wh and archived_at is null order by is_default desc, created_at limit 1;
      end if;
    end if;

    if jsonb_typeof(v_row -> 'qty') <> 'number' or (v_row ->> 'qty')::numeric <= 0 then
      v_errs := private.import_err(v_errs, v_i, 'qty', 'invalid_number');
    end if;
    if not private.import_num_ok(v_row -> 'unit_cost') then
      v_errs := private.import_err(v_errs, v_i, 'unit_cost', 'invalid_number');
    end if;
    if nullif(v_row ->> 'expiry_date', '') is not null and v_row ->> 'expiry_date' !~ '^\d{4}-\d{2}-\d{2}$' then
      v_errs := private.import_err(v_errs, v_i, 'expiry_date', 'invalid_date');
    end if;

    if v_variant is not null and v_wh is not null and v_loc is not null then
      v_lines := jsonb_set(v_lines, array[v_wh::text],
        coalesce(v_lines -> v_wh::text, '[]'::jsonb) || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
          'variant_id', v_variant, 'location_id', v_loc, 'qty', v_row -> 'qty',
          'unit_cost', coalesce(v_row -> 'unit_cost', to_jsonb((select cost_price from public.product_variants where id = v_variant))),
          'lot_no', nullif(btrim(v_row ->> 'lot_no'), ''),
          'expiry_date', nullif(v_row ->> 'expiry_date', '')))));
    end if;
  end loop;

  if jsonb_array_length(v_errs) > 0 or p_dry_run then
    return jsonb_build_object('ok', jsonb_array_length(v_errs) = 0, 'dry_run', p_dry_run,
                              'created', jsonb_array_length(p_rows), 'updated', 0,
                              'documents', (select count(*) from jsonb_object_keys(v_lines)), 'errors', v_errs);
  end if;

  for v_key in select jsonb_object_keys(v_lines) loop
    perform public.stock_post_document(jsonb_build_object(
      'org_id', p_org, 'warehouse_id', v_key, 'kind', 'opening', 'note', 'Import',
      'idempotency_key', 'import:' || md5(p_org::text || v_key || (v_lines -> v_key)::text),
      'lines', v_lines -> v_key));
    v_docs := v_docs + 1;
  end loop;

  return jsonb_build_object('ok', true, 'dry_run', false, 'created', jsonb_array_length(p_rows), 'updated', 0,
                            'documents', v_docs, 'errors', '[]'::jsonb);
end;
$$;

revoke execute on function public.import_products(uuid, jsonb, boolean) from public, anon;
revoke execute on function public.import_partners(uuid, jsonb, boolean) from public, anon;
revoke execute on function public.import_opening_stock(uuid, jsonb, boolean) from public, anon;
grant execute on function public.import_products(uuid, jsonb, boolean) to authenticated;
grant execute on function public.import_partners(uuid, jsonb, boolean) to authenticated;
grant execute on function public.import_opening_stock(uuid, jsonb, boolean) to authenticated;

-- Audit log listing needs actor names; profiles are readable to co-members already.
create index if not exists audit_logs_org_table_at_idx on public.audit_logs (org_id, table_name, at desc);
