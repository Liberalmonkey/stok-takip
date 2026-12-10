-- Phase 3: catalog, barcodes, custom fields, warehouses & locations, product media storage.
-- See docs/MASTER_PLAN.md §3.2, §3.3, §3.6.

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.product_type as enum ('stocked', 'consumable', 'service', 'kit');
create type public.tracking_type as enum ('none', 'lot', 'serial');
create type public.uom_kind as enum ('count', 'weight', 'volume', 'length', 'area', 'time');
create type public.barcode_symbology as enum ('ean13', 'ean8', 'upca', 'code128', 'qr', 'other');
create type public.warehouse_type as enum ('main', 'store', 'transit', 'virtual', 'third_party');
create type public.location_type as enum ('zone', 'aisle', 'rack', 'shelf', 'bin');
create type public.custom_field_entity as enum ('product', 'variant', 'partner', 'warehouse');
create type public.custom_field_type as enum ('text', 'number', 'date', 'bool', 'select', 'multiselect');

-- ---------------------------------------------------------------------------
-- Master data
-- ---------------------------------------------------------------------------
create table public.tax_rates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  name text not null,
  rate numeric(6, 3) not null check (rate >= 0 and rate <= 100),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  archived_at timestamptz,
  unique (org_id, name)
);
create index tax_rates_org_id_idx on public.tax_rates (org_id);

create table public.uoms (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  code text not null check (char_length(code) between 1 and 16),
  name text not null,
  kind public.uom_kind not null default 'count',
  decimals smallint not null default 0 check (decimals between 0 and 4),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  unique (org_id, code)
);
create index uoms_org_id_idx on public.uoms (org_id);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  parent_id uuid references public.categories (id) on delete restrict,
  name text not null check (char_length(name) between 1 and 120),
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  check (parent_id is distinct from id)
);
create index categories_org_id_idx on public.categories (org_id);
create index categories_parent_id_idx on public.categories (parent_id);
create unique index categories_unique_name on public.categories (org_id, coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name));

create table public.brands (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);
create index brands_org_id_idx on public.brands (org_id);
create unique index brands_unique_name on public.brands (org_id, lower(name));

create table public.custom_field_definitions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  entity public.custom_field_entity not null,
  key text not null check (key ~ '^[a-z][a-z0-9_]{0,39}$'),
  label jsonb not null default '{}'::jsonb,
  field_type public.custom_field_type not null default 'text',
  options jsonb not null default '[]'::jsonb,
  required boolean not null default false,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  unique (org_id, entity, key)
);
create index custom_field_definitions_org_id_idx on public.custom_field_definitions (org_id);

-- ---------------------------------------------------------------------------
-- Products
-- ---------------------------------------------------------------------------
create table public.products (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  description text,
  type public.product_type not null default 'stocked',
  category_id uuid references public.categories (id) on delete set null,
  brand_id uuid references public.brands (id) on delete set null,
  base_uom_id uuid not null references public.uoms (id) on delete restrict,
  tax_rate_id uuid references public.tax_rates (id) on delete set null,
  tracking public.tracking_type not null default 'none',
  track_expiry boolean not null default false,
  attributes jsonb not null default '[]'::jsonb, -- [{name:'Renk', values:['Kırmızı','Mavi']}]
  custom jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);
create index products_org_id_idx on public.products (org_id);
create index products_category_id_idx on public.products (category_id);
create index products_brand_id_idx on public.products (brand_id);
create index products_name_trgm on public.products using gin (name extensions.gin_trgm_ops);

create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  sku text not null check (char_length(sku) between 1 and 64),
  name text,
  option_values jsonb not null default '{}'::jsonb,
  cost_price numeric(18, 4) not null default 0 check (cost_price >= 0),
  sale_price numeric(18, 4) not null default 0 check (sale_price >= 0),
  reorder_point numeric(18, 4) not null default 0 check (reorder_point >= 0),
  reorder_qty numeric(18, 4) not null default 0 check (reorder_qty >= 0),
  min_qty numeric(18, 4),
  max_qty numeric(18, 4),
  weight_kg numeric(12, 4),
  dims jsonb not null default '{}'::jsonb,
  custom jsonb not null default '{}'::jsonb,
  is_default boolean not null default false,
  is_active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  unique (org_id, sku)
);
create index product_variants_product_id_idx on public.product_variants (product_id);
create index product_variants_org_id_idx on public.product_variants (org_id);
create index product_variants_sku_trgm on public.product_variants using gin (sku extensions.gin_trgm_ops);
create unique index product_variants_one_default on public.product_variants (product_id) where is_default;

create table public.product_barcodes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  variant_id uuid not null references public.product_variants (id) on delete cascade,
  barcode text not null check (char_length(barcode) between 1 and 128),
  symbology public.barcode_symbology not null default 'code128',
  uom_id uuid references public.uoms (id) on delete set null,
  pack_qty numeric(18, 4) not null default 1 check (pack_qty > 0),
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  unique (org_id, barcode)
);
create index product_barcodes_variant_id_idx on public.product_barcodes (variant_id);

create table public.uom_conversions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  variant_id uuid references public.product_variants (id) on delete cascade,
  from_uom_id uuid not null references public.uoms (id) on delete cascade,
  to_uom_id uuid not null references public.uoms (id) on delete cascade,
  factor numeric(18, 6) not null check (factor > 0),
  created_at timestamptz not null default now(),
  check (from_uom_id <> to_uom_id)
);
create index uom_conversions_org_id_idx on public.uom_conversions (org_id);
create unique index uom_conversions_unique on public.uom_conversions
  (org_id, coalesce(variant_id, '00000000-0000-0000-0000-000000000000'::uuid), from_uom_id, to_uom_id);

create table public.product_media (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  variant_id uuid references public.product_variants (id) on delete cascade,
  storage_path text not null,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index product_media_product_id_idx on public.product_media (product_id);
create index product_media_org_id_idx on public.product_media (org_id);

-- ---------------------------------------------------------------------------
-- Warehouses & locations
-- ---------------------------------------------------------------------------
create table public.warehouses (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete restrict,
  code text not null check (char_length(code) between 1 and 16),
  name text not null,
  type public.warehouse_type not null default 'main',
  address jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  unique (org_id, code)
);
create index warehouses_org_id_idx on public.warehouses (org_id);
create index warehouses_branch_id_idx on public.warehouses (branch_id);

create table public.locations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  warehouse_id uuid not null references public.warehouses (id) on delete cascade,
  parent_id uuid references public.locations (id) on delete restrict,
  code text not null check (char_length(code) between 1 and 32),
  name text,
  type public.location_type not null default 'bin',
  is_pickable boolean not null default true,
  is_default boolean not null default false,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  unique (warehouse_id, code),
  check (parent_id is distinct from id)
);
create index locations_org_id_idx on public.locations (org_id);
create index locations_parent_id_idx on public.locations (parent_id);
create unique index locations_one_default on public.locations (warehouse_id) where is_default;

-- ---------------------------------------------------------------------------
-- Integrity triggers
-- ---------------------------------------------------------------------------
-- Child rows must belong to the same org as their parent (defense in depth vs. crafted ids).
create or replace function private.assert_same_org()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_parent_org uuid;
begin
  if tg_table_name = 'product_variants' then
    select org_id into v_parent_org from public.products where id = new.product_id;
  elsif tg_table_name = 'product_barcodes' then
    select org_id into v_parent_org from public.product_variants where id = new.variant_id;
  elsif tg_table_name = 'product_media' then
    select org_id into v_parent_org from public.products where id = new.product_id;
  elsif tg_table_name = 'locations' then
    select org_id into v_parent_org from public.warehouses where id = new.warehouse_id;
  elsif tg_table_name = 'warehouses' then
    select org_id into v_parent_org from public.branches where id = new.branch_id;
  elsif tg_table_name = 'categories' then
    if new.parent_id is null then return new; end if;
    select org_id into v_parent_org from public.categories where id = new.parent_id;
  elsif tg_table_name = 'products' then
    select org_id into v_parent_org from public.uoms where id = new.base_uom_id;
    if v_parent_org is distinct from new.org_id then
      raise exception 'Cross-organization reference' using errcode = '42501';
    end if;
    if new.category_id is not null then
      select org_id into v_parent_org from public.categories where id = new.category_id;
      if v_parent_org is distinct from new.org_id then
        raise exception 'Cross-organization reference' using errcode = '42501';
      end if;
    end if;
    if new.brand_id is not null then
      select org_id into v_parent_org from public.brands where id = new.brand_id;
      if v_parent_org is distinct from new.org_id then
        raise exception 'Cross-organization reference' using errcode = '42501';
      end if;
    end if;
    if new.tax_rate_id is not null then
      select org_id into v_parent_org from public.tax_rates where id = new.tax_rate_id;
    else
      v_parent_org := new.org_id;
    end if;
  end if;

  if v_parent_org is distinct from new.org_id then
    raise exception 'Cross-organization reference' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger products_same_org before insert or update on public.products
  for each row execute function private.assert_same_org();
create trigger product_variants_same_org before insert or update on public.product_variants
  for each row execute function private.assert_same_org();
create trigger product_barcodes_same_org before insert or update on public.product_barcodes
  for each row execute function private.assert_same_org();
create trigger product_media_same_org before insert or update on public.product_media
  for each row execute function private.assert_same_org();
create trigger warehouses_same_org before insert or update on public.warehouses
  for each row execute function private.assert_same_org();
create trigger locations_same_org before insert or update on public.locations
  for each row execute function private.assert_same_org();
create trigger categories_same_org before insert or update on public.categories
  for each row execute function private.assert_same_org();

-- Prevent cycles in category / location trees.
create or replace function private.assert_no_tree_cycle()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_cycle boolean;
begin
  if new.parent_id is null then
    return new;
  end if;
  if tg_table_name = 'categories' then
    with recursive up as (
      select c.id, c.parent_id from public.categories c where c.id = new.parent_id
      union all
      select c.id, c.parent_id from public.categories c join up on c.id = up.parent_id
    )
    select exists (select 1 from up where up.id = new.id) into v_cycle;
  else
    with recursive up as (
      select l.id, l.parent_id from public.locations l where l.id = new.parent_id
      union all
      select l.id, l.parent_id from public.locations l join up on l.id = up.parent_id
    )
    select exists (select 1 from up where up.id = new.id) into v_cycle;
  end if;
  if v_cycle then
    raise exception 'Tree cycle detected' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger categories_no_cycle before update of parent_id on public.categories
  for each row execute function private.assert_no_tree_cycle();
create trigger locations_no_cycle before update of parent_id on public.locations
  for each row execute function private.assert_no_tree_cycle();

-- Every warehouse gets a default root location.
create or replace function private.create_default_location()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.locations (org_id, warehouse_id, code, name, type, is_default)
  values (new.org_id, new.id, 'GENEL', 'Genel', 'zone', true);
  return new;
end;
$$;

create trigger warehouses_default_location after insert on public.warehouses
  for each row execute function private.create_default_location();

-- updated_at
create trigger uoms_updated_at before update on public.uoms for each row execute function private.set_updated_at();
create trigger categories_updated_at before update on public.categories for each row execute function private.set_updated_at();
create trigger brands_updated_at before update on public.brands for each row execute function private.set_updated_at();
create trigger custom_field_definitions_updated_at before update on public.custom_field_definitions for each row execute function private.set_updated_at();
create trigger products_updated_at before update on public.products for each row execute function private.set_updated_at();
create trigger product_variants_updated_at before update on public.product_variants for each row execute function private.set_updated_at();
create trigger warehouses_updated_at before update on public.warehouses for each row execute function private.set_updated_at();
create trigger locations_updated_at before update on public.locations for each row execute function private.set_updated_at();

-- audit
create trigger products_audit after insert or update or delete on public.products for each row execute function private.audit_row();
create trigger product_variants_audit after insert or update or delete on public.product_variants for each row execute function private.audit_row();
create trigger product_barcodes_audit after insert or update or delete on public.product_barcodes for each row execute function private.audit_row();
create trigger warehouses_audit after insert or update or delete on public.warehouses for each row execute function private.audit_row();
create trigger locations_audit after insert or update or delete on public.locations for each row execute function private.audit_row();
create trigger custom_field_definitions_audit after insert or update or delete on public.custom_field_definitions for each row execute function private.audit_row();

-- ---------------------------------------------------------------------------
-- Tree views (security invoker → RLS of base tables applies)
-- ---------------------------------------------------------------------------
create view public.v_categories with (security_invoker = on) as
with recursive tree as (
  select c.id, c.org_id, c.parent_id, c.name, c.sort, c.archived_at,
         c.name::text as path, 0 as depth, array[c.sort::text || c.name] as sort_path
  from public.categories c
  where c.parent_id is null
  union all
  select c.id, c.org_id, c.parent_id, c.name, c.sort, c.archived_at,
         t.path || ' › ' || c.name, t.depth + 1, t.sort_path || (c.sort::text || c.name)
  from public.categories c
  join tree t on c.parent_id = t.id
)
select id, org_id, parent_id, name, sort, archived_at, path, depth, sort_path from tree;

create view public.v_locations with (security_invoker = on) as
with recursive tree as (
  select l.id, l.org_id, l.warehouse_id, l.parent_id, l.code, l.name, l.type, l.is_pickable,
         l.is_default, l.archived_at, l.code::text as path, 0 as depth
  from public.locations l
  where l.parent_id is null
  union all
  select l.id, l.org_id, l.warehouse_id, l.parent_id, l.code, l.name, l.type, l.is_pickable,
         l.is_default, l.archived_at, t.path || '/' || l.code, t.depth + 1
  from public.locations l
  join tree t on l.parent_id = t.id
)
select * from tree;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.tax_rates enable row level security;
alter table public.uoms enable row level security;
alter table public.categories enable row level security;
alter table public.brands enable row level security;
alter table public.custom_field_definitions enable row level security;
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.product_barcodes enable row level security;
alter table public.uom_conversions enable row level security;
alter table public.product_media enable row level security;
alter table public.warehouses enable row level security;
alter table public.locations enable row level security;

-- Catalog tables: members read, catalog.write writes.
do $$
declare
  t text;
begin
  foreach t in array array[
    'uoms', 'categories', 'brands', 'products', 'product_variants',
    'product_barcodes', 'uom_conversions', 'product_media'
  ] loop
    execute format(
      'create policy %1$s_select on public.%1$s for select to authenticated
         using (org_id in (select private.user_org_ids()))', t);
    execute format(
      'create policy %1$s_insert on public.%1$s for insert to authenticated
         with check ((select private.has_perm(org_id, ''catalog.write'')))', t);
    execute format(
      'create policy %1$s_update on public.%1$s for update to authenticated
         using ((select private.has_perm(org_id, ''catalog.write'')))
         with check ((select private.has_perm(org_id, ''catalog.write'')))', t);
    execute format(
      'create policy %1$s_delete on public.%1$s for delete to authenticated
         using ((select private.has_perm(org_id, ''catalog.write'')))', t);
  end loop;

  -- Settings tables: members read, settings.manage writes.
  foreach t in array array['tax_rates', 'custom_field_definitions'] loop
    execute format(
      'create policy %1$s_select on public.%1$s for select to authenticated
         using (org_id in (select private.user_org_ids()))', t);
    execute format(
      'create policy %1$s_write on public.%1$s for all to authenticated
         using ((select private.has_perm(org_id, ''settings.manage'')))
         with check ((select private.has_perm(org_id, ''settings.manage'')))', t);
  end loop;
end;
$$;

-- Warehouses: branch-scoped read, settings.manage write.
create policy warehouses_select on public.warehouses for select to authenticated
  using ((select private.can_branch(org_id, branch_id)));
create policy warehouses_write on public.warehouses for all to authenticated
  using ((select private.has_perm(org_id, 'settings.manage')))
  with check ((select private.has_perm(org_id, 'settings.manage')));

create policy locations_select on public.locations for select to authenticated
  using (exists (select 1 from public.warehouses w where w.id = locations.warehouse_id));
create policy locations_write on public.locations for all to authenticated
  using ((select private.has_perm(org_id, 'settings.manage')))
  with check ((select private.has_perm(org_id, 'settings.manage')));

-- ---------------------------------------------------------------------------
-- Storage: product media (private bucket, path = {org_id}/{product_id}/{file})
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-media', 'product-media', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy product_media_read on storage.objects for select to authenticated
  using (
    bucket_id = 'product-media'
    and exists (
      select 1 from private.user_org_ids() o where o::text = (storage.foldername(name))[1]
    )
  );
create policy product_media_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'product-media'
    and exists (
      select 1 from private.user_org_ids() o
      where o::text = (storage.foldername(name))[1]
        and private.has_perm(o, 'catalog.write')
    )
  );
create policy product_media_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'product-media'
    and exists (
      select 1 from private.user_org_ids() o
      where o::text = (storage.foldername(name))[1]
        and private.has_perm(o, 'catalog.write')
    )
  );

-- ---------------------------------------------------------------------------
-- Org defaults (UoMs, VAT, main warehouse)
-- ---------------------------------------------------------------------------
create or replace function private.seed_org_defaults(p_org_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_branch uuid;
begin
  insert into public.uoms (org_id, code, name, kind, decimals) values
    (p_org_id, 'ADET', 'Adet', 'count', 0),
    (p_org_id, 'KOLI', 'Koli', 'count', 0),
    (p_org_id, 'PAKET', 'Paket', 'count', 0),
    (p_org_id, 'KG', 'Kilogram', 'weight', 3),
    (p_org_id, 'G', 'Gram', 'weight', 0),
    (p_org_id, 'LT', 'Litre', 'volume', 3),
    (p_org_id, 'ML', 'Mililitre', 'volume', 0),
    (p_org_id, 'M', 'Metre', 'length', 2),
    (p_org_id, 'M2', 'Metrekare', 'area', 2),
    (p_org_id, 'SAAT', 'Saat', 'time', 2)
  on conflict (org_id, code) do nothing;

  insert into public.tax_rates (org_id, name, rate, is_default) values
    (p_org_id, 'KDV %0', 0, false),
    (p_org_id, 'KDV %1', 1, false),
    (p_org_id, 'KDV %10', 10, false),
    (p_org_id, 'KDV %20', 20, true)
  on conflict (org_id, name) do nothing;

  if not exists (select 1 from public.warehouses where org_id = p_org_id) then
    select id into v_branch from public.branches where org_id = p_org_id order by created_at limit 1;
    if v_branch is not null then
      insert into public.warehouses (org_id, branch_id, code, name, type)
      values (p_org_id, v_branch, 'ANA', 'Ana Depo', 'main');
    end if;
  end if;
end;
$$;

-- Seed existing organizations.
select private.seed_org_defaults(id) from public.organizations;

-- Seed new organizations right after their first branch exists.
create or replace function private.seed_org_defaults_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.seed_org_defaults(new.org_id);
  return new;
end;
$$;

create trigger branches_seed_org_defaults after insert on public.branches
  for each row execute function private.seed_org_defaults_trigger();

-- ---------------------------------------------------------------------------
-- RPC: save product (atomic product + variants + barcodes)
-- ---------------------------------------------------------------------------
-- p = {
--   id?, org_id, name, description?, type, category_id?, brand_id?, base_uom_id, tax_rate_id?,
--   tracking, track_expiry, attributes, custom, is_active,
--   variants: [{ id?, sku, name?, option_values, cost_price, sale_price, reorder_point,
--                reorder_qty, is_default, custom?, barcodes: [{ barcode, symbology, pack_qty }] }]
-- }
create or replace function public.save_product(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := (p ->> 'org_id')::uuid;
  v_product_id uuid := nullif(p ->> 'id', '')::uuid;
  v_variant jsonb;
  v_variant_id uuid;
  v_barcode jsonb;
  v_keep uuid[] := '{}';
  v_has_default boolean;
begin
  if not private.has_perm(v_org, 'catalog.write') then
    raise exception 'Forbidden' using errcode = '42501';
  end if;
  if jsonb_array_length(coalesce(p -> 'variants', '[]'::jsonb)) = 0 then
    raise exception 'At least one variant is required' using errcode = '23514';
  end if;

  if v_product_id is null then
    insert into public.products (
      org_id, name, description, type, category_id, brand_id, base_uom_id, tax_rate_id,
      tracking, track_expiry, attributes, custom, is_active, created_by
    ) values (
      v_org,
      p ->> 'name',
      nullif(p ->> 'description', ''),
      coalesce((p ->> 'type')::public.product_type, 'stocked'),
      nullif(p ->> 'category_id', '')::uuid,
      nullif(p ->> 'brand_id', '')::uuid,
      (p ->> 'base_uom_id')::uuid,
      nullif(p ->> 'tax_rate_id', '')::uuid,
      coalesce((p ->> 'tracking')::public.tracking_type, 'none'),
      coalesce((p ->> 'track_expiry')::boolean, false),
      coalesce(p -> 'attributes', '[]'::jsonb),
      coalesce(p -> 'custom', '{}'::jsonb),
      coalesce((p ->> 'is_active')::boolean, true),
      (select auth.uid())
    )
    returning id into v_product_id;
  else
    update public.products set
      name = p ->> 'name',
      description = nullif(p ->> 'description', ''),
      type = coalesce((p ->> 'type')::public.product_type, type),
      category_id = nullif(p ->> 'category_id', '')::uuid,
      brand_id = nullif(p ->> 'brand_id', '')::uuid,
      base_uom_id = (p ->> 'base_uom_id')::uuid,
      tax_rate_id = nullif(p ->> 'tax_rate_id', '')::uuid,
      tracking = coalesce((p ->> 'tracking')::public.tracking_type, tracking),
      track_expiry = coalesce((p ->> 'track_expiry')::boolean, track_expiry),
      attributes = coalesce(p -> 'attributes', attributes),
      custom = coalesce(p -> 'custom', custom),
      is_active = coalesce((p ->> 'is_active')::boolean, is_active)
    where id = v_product_id and org_id = v_org;
    if not found then
      raise exception 'Product not found' using errcode = 'P0002';
    end if;
    -- Clear default flag first so the partial unique index allows re-assignment.
    update public.product_variants set is_default = false
     where product_id = v_product_id and is_default;
  end if;

  v_has_default := exists (
    select 1 from jsonb_array_elements(p -> 'variants') e where (e ->> 'is_default')::boolean
  );

  for v_variant in select value from jsonb_array_elements(p -> 'variants')
  loop
    v_variant_id := nullif(v_variant ->> 'id', '')::uuid;
    if v_variant_id is null then
      insert into public.product_variants (
        org_id, product_id, sku, name, option_values, cost_price, sale_price,
        reorder_point, reorder_qty, is_default, custom
      ) values (
        v_org, v_product_id,
        trim(v_variant ->> 'sku'),
        nullif(v_variant ->> 'name', ''),
        coalesce(v_variant -> 'option_values', '{}'::jsonb),
        coalesce((v_variant ->> 'cost_price')::numeric, 0),
        coalesce((v_variant ->> 'sale_price')::numeric, 0),
        coalesce((v_variant ->> 'reorder_point')::numeric, 0),
        coalesce((v_variant ->> 'reorder_qty')::numeric, 0),
        case when v_has_default then coalesce((v_variant ->> 'is_default')::boolean, false)
             else cardinality(v_keep) = 0 end,
        coalesce(v_variant -> 'custom', '{}'::jsonb)
      )
      returning id into v_variant_id;
    else
      update public.product_variants set
        sku = trim(v_variant ->> 'sku'),
        name = nullif(v_variant ->> 'name', ''),
        option_values = coalesce(v_variant -> 'option_values', option_values),
        cost_price = coalesce((v_variant ->> 'cost_price')::numeric, cost_price),
        sale_price = coalesce((v_variant ->> 'sale_price')::numeric, sale_price),
        reorder_point = coalesce((v_variant ->> 'reorder_point')::numeric, reorder_point),
        reorder_qty = coalesce((v_variant ->> 'reorder_qty')::numeric, reorder_qty),
        is_default = case when v_has_default then coalesce((v_variant ->> 'is_default')::boolean, false)
                          else cardinality(v_keep) = 0 end,
        custom = coalesce(v_variant -> 'custom', custom),
        archived_at = null
      where id = v_variant_id and product_id = v_product_id;
      if not found then
        raise exception 'Variant not found' using errcode = 'P0002';
      end if;
    end if;
    v_keep := v_keep || v_variant_id;

    delete from public.product_barcodes where variant_id = v_variant_id;
    for v_barcode in select value from jsonb_array_elements(coalesce(v_variant -> 'barcodes', '[]'::jsonb))
    loop
      insert into public.product_barcodes (org_id, variant_id, barcode, symbology, pack_qty, is_primary)
      values (
        v_org, v_variant_id,
        trim(v_barcode ->> 'barcode'),
        coalesce((v_barcode ->> 'symbology')::public.barcode_symbology, 'code128'),
        coalesce((v_barcode ->> 'pack_qty')::numeric, 1),
        not exists (select 1 from public.product_barcodes b where b.variant_id = v_variant_id)
      );
    end loop;
  end loop;

  -- Variants removed from the payload are archived (stock history may reference them later).
  update public.product_variants
     set archived_at = now(), is_active = false
   where product_id = v_product_id and not (id = any (v_keep)) and archived_at is null;

  return v_product_id;
end;
$$;

revoke execute on function public.save_product(jsonb) from public, anon;
grant execute on function public.save_product(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- RPC: catalog lookup for scanner / command palette (RLS applies)
-- ---------------------------------------------------------------------------
create or replace function public.lookup_variants(p_org_id uuid, p_query text, p_limit int default 10)
returns table (
  variant_id uuid,
  product_id uuid,
  sku text,
  product_name text,
  variant_name text,
  matched_barcode text,
  exact boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  with q as (select trim(p_query) as q)
  select v.id, p.id, v.sku, p.name, v.name, b.barcode, true
  from public.product_barcodes b
  join public.product_variants v on v.id = b.variant_id
  join public.products p on p.id = v.product_id
  where b.org_id = p_org_id and b.barcode = (select q from q)
  union all
  select v.id, p.id, v.sku, p.name, v.name, null, true
  from public.product_variants v
  join public.products p on p.id = v.product_id
  where v.org_id = p_org_id and lower(v.sku) = lower((select q from q)) and v.archived_at is null
  union all
  (
    select v.id, p.id, v.sku, p.name, v.name, null, false
    from public.product_variants v
    join public.products p on p.id = v.product_id
    where v.org_id = p_org_id
      and v.archived_at is null
      and p.archived_at is null
      and (p.name ilike '%' || (select q from q) || '%' or v.sku ilike '%' || (select q from q) || '%')
    order by p.name
    limit greatest(1, least(p_limit, 50))
  );
$$;

grant execute on function public.lookup_variants(uuid, text, int) to authenticated;

-- Functions added in this migration that policies/triggers call as the user.
grant execute on all functions in schema private to authenticated;
