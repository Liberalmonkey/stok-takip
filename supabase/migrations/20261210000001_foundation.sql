-- Foundation: tenancy, RBAC, audit, document numbering.
-- See docs/MASTER_PLAN.md §3.1 and §3.6.

create extension if not exists pg_trgm with schema extensions;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.org_role as enum ('owner', 'admin', 'manager', 'warehouse', 'sales', 'viewer');
create type public.membership_status as enum ('active', 'suspended');
create type public.industry_preset as enum (
  'general', 'retail', 'wholesale', 'ecommerce', 'manufacturing',
  'warehouse_3pl', 'service_parts', 'food_pharma'
);

-- ---------------------------------------------------------------------------
-- Generic helpers
-- ---------------------------------------------------------------------------
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  avatar_path text,
  locale text not null default 'tr',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$'),
  base_currency char(3) not null default 'TRY',
  locale text not null default 'tr',
  timezone text not null default 'Europe/Istanbul',
  industry_preset public.industry_preset not null default 'general',
  settings jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);

create table public.branches (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  code text not null,
  name text not null,
  address jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  unique (org_id, code)
);
create index branches_org_id_idx on public.branches (org_id);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.org_role not null default 'viewer',
  -- null = access to all branches
  branch_ids uuid[],
  status public.membership_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, user_id)
);
create index memberships_user_id_idx on public.memberships (user_id);
create index memberships_org_id_idx on public.memberships (org_id);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  email text not null,
  role public.org_role not null default 'viewer',
  token_hash text not null unique,
  invited_by uuid references auth.users (id) on delete set null,
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);
create index invitations_org_id_idx on public.invitations (org_id);

create table public.document_sequences (
  org_id uuid not null references public.organizations (id) on delete cascade,
  doc_type text not null,
  prefix text not null,
  next_value bigint not null default 1,
  padding int not null default 5,
  primary key (org_id, doc_type)
);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organizations (id) on delete cascade,
  actor_id uuid,
  table_name text not null,
  record_id text,
  action text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  old_data jsonb,
  new_data jsonb,
  at timestamptz not null default now()
);
create index audit_logs_org_at_idx on public.audit_logs (org_id, at desc);
create index audit_logs_record_idx on public.audit_logs (table_name, record_id);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();
create trigger organizations_updated_at before update on public.organizations
  for each row execute function private.set_updated_at();
create trigger branches_updated_at before update on public.branches
  for each row execute function private.set_updated_at();
create trigger memberships_updated_at before update on public.memberships
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Access helpers (SECURITY DEFINER, not exposed through PostgREST)
-- ---------------------------------------------------------------------------
create or replace function private.user_org_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.org_id
  from public.memberships m
  where m.user_id = (select auth.uid())
    and m.status = 'active';
$$;

create or replace function private.org_role(p_org_id uuid)
returns public.org_role
language sql
stable
security definer
set search_path = ''
as $$
  select m.role
  from public.memberships m
  where m.org_id = p_org_id
    and m.user_id = (select auth.uid())
    and m.status = 'active';
$$;

-- Single source of truth for role → permission mapping.
-- Mirror: src/lib/auth/permissions.ts (keep both in sync).
create or replace function private.role_permissions(p_role public.org_role)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select case p_role
    when 'owner' then array[
      'org.manage', 'org.delete', 'members.manage', 'settings.manage', 'audit.read',
      'catalog.read', 'catalog.write', 'stock.read', 'stock.write',
      'purchasing.read', 'purchasing.write', 'sales.read', 'sales.write',
      'finance.read', 'finance.write', 'reports.read'
    ]
    when 'admin' then array[
      'org.manage', 'members.manage', 'settings.manage', 'audit.read',
      'catalog.read', 'catalog.write', 'stock.read', 'stock.write',
      'purchasing.read', 'purchasing.write', 'sales.read', 'sales.write',
      'finance.read', 'finance.write', 'reports.read'
    ]
    when 'manager' then array[
      'audit.read',
      'catalog.read', 'catalog.write', 'stock.read', 'stock.write',
      'purchasing.read', 'purchasing.write', 'sales.read', 'sales.write',
      'finance.read', 'finance.write', 'reports.read'
    ]
    when 'warehouse' then array[
      'catalog.read', 'stock.read', 'stock.write', 'purchasing.read', 'sales.read'
    ]
    when 'sales' then array[
      'catalog.read', 'stock.read', 'sales.read', 'sales.write', 'finance.read'
    ]
    when 'viewer' then array[
      'catalog.read', 'stock.read', 'purchasing.read', 'sales.read', 'finance.read', 'reports.read'
    ]
  end;
$$;

create or replace function private.has_perm(p_org_id uuid, p_perm text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(p_perm = any (private.role_permissions(private.org_role(p_org_id))), false);
$$;

create or replace function private.can_branch(p_org_id uuid, p_branch_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.org_id = p_org_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and (m.branch_ids is null or p_branch_id = any (m.branch_ids))
  );
$$;

grant execute on all functions in schema private to authenticated;

-- ---------------------------------------------------------------------------
-- Industry presets → feature flags (MASTER_PLAN §2)
-- ---------------------------------------------------------------------------
create or replace function private.industry_features(p_preset public.industry_preset)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'variants',          p_preset in ('retail', 'wholesale', 'ecommerce', 'general'),
    'multi_warehouse',   p_preset in ('wholesale', 'ecommerce', 'manufacturing', 'warehouse_3pl', 'food_pharma'),
    'bins',              p_preset in ('manufacturing', 'warehouse_3pl', 'service_parts', 'food_pharma'),
    'lots',              p_preset in ('manufacturing', 'warehouse_3pl', 'food_pharma'),
    'serials',           p_preset in ('service_parts'),
    'expiry',            p_preset in ('food_pharma'),
    'bom',               p_preset in ('manufacturing'),
    'purchasing',        p_preset <> 'warehouse_3pl',
    'sales',             p_preset <> 'warehouse_3pl',
    'returns_rma',       p_preset <> 'manufacturing',
    'invoicing',         p_preset <> 'warehouse_3pl',
    'price_lists',       p_preset in ('wholesale'),
    'client_owned_stock', p_preset in ('warehouse_3pl')
  );
$$;

-- ---------------------------------------------------------------------------
-- Audit trigger (append-only log)
-- ---------------------------------------------------------------------------
create or replace function private.audit_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row jsonb := to_jsonb(coalesce(new, old));
  v_org uuid;
begin
  v_org := case when tg_table_name = 'organizations'
                then (v_row ->> 'id')::uuid
                else (v_row ->> 'org_id')::uuid end;

  -- Organization deletion cascades; skip rows whose org no longer exists.
  if not exists (select 1 from public.organizations o where o.id = v_org) then
    return coalesce(new, old);
  end if;

  insert into public.audit_logs (org_id, actor_id, table_name, record_id, action, old_data, new_data)
  values (
    v_org,
    (select auth.uid()),
    tg_table_name,
    v_row ->> 'id',
    tg_op,
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );
  return coalesce(new, old);
end;
$$;

create or replace function private.prevent_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Allow only FK cascades (organization deletion); block direct UPDATE/DELETE.
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then
    return old;
  end if;
  raise exception 'Table % is append-only', tg_table_name using errcode = '42501';
end;
$$;

create trigger audit_logs_immutable before update or delete on public.audit_logs
  for each row execute function private.prevent_mutation();

create trigger organizations_audit after insert or update on public.organizations
  for each row execute function private.audit_row();
create trigger branches_audit after insert or update or delete on public.branches
  for each row execute function private.audit_row();
create trigger memberships_audit after insert or update or delete on public.memberships
  for each row execute function private.audit_row();

-- ---------------------------------------------------------------------------
-- Auth hook: profile on signup
-- ---------------------------------------------------------------------------
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)));
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.branches enable row level security;
alter table public.memberships enable row level security;
alter table public.invitations enable row level security;
alter table public.document_sequences enable row level security;
alter table public.audit_logs enable row level security;

-- profiles: self + co-members
create policy profiles_select on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or exists (
      select 1 from public.memberships m
      where m.user_id = profiles.id
        and m.org_id in (select private.user_org_ids())
    )
  );
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- organizations: members read; org.manage updates; creation via RPC only
create policy organizations_select on public.organizations for select to authenticated
  using (id in (select private.user_org_ids()));
create policy organizations_update on public.organizations for update to authenticated
  using ((select private.has_perm(id, 'org.manage')))
  with check ((select private.has_perm(id, 'org.manage')));
create policy organizations_delete on public.organizations for delete to authenticated
  using ((select private.has_perm(id, 'org.delete')));

-- branches
create policy branches_select on public.branches for select to authenticated
  using (org_id in (select private.user_org_ids()));
create policy branches_write on public.branches for all to authenticated
  using ((select private.has_perm(org_id, 'settings.manage')))
  with check ((select private.has_perm(org_id, 'settings.manage')));

-- memberships: members see co-members; members.manage writes (owner role guarded in RPCs)
create policy memberships_select on public.memberships for select to authenticated
  using (org_id in (select private.user_org_ids()));
create policy memberships_update on public.memberships for update to authenticated
  using ((select private.has_perm(org_id, 'members.manage')) and role <> 'owner')
  with check ((select private.has_perm(org_id, 'members.manage')) and role <> 'owner');
create policy memberships_delete on public.memberships for delete to authenticated
  using (
    ((select private.has_perm(org_id, 'members.manage')) and role <> 'owner')
    or (user_id = (select auth.uid()) and role <> 'owner')
  );

-- invitations
create policy invitations_all on public.invitations for all to authenticated
  using ((select private.has_perm(org_id, 'members.manage')))
  with check ((select private.has_perm(org_id, 'members.manage')));

-- document sequences: read for members, writes via RPC only
create policy document_sequences_select on public.document_sequences for select to authenticated
  using (org_id in (select private.user_org_ids()));
create policy document_sequences_update on public.document_sequences for update to authenticated
  using ((select private.has_perm(org_id, 'settings.manage')))
  with check ((select private.has_perm(org_id, 'settings.manage')));

-- audit logs: read only
create policy audit_logs_select on public.audit_logs for select to authenticated
  using ((select private.has_perm(org_id, 'audit.read')));

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------
create or replace function public.create_organization(
  p_name text,
  p_slug text,
  p_industry public.industry_preset default 'general',
  p_currency char(3) default 'TRY'
)
returns public.organizations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_org public.organizations;
begin
  if v_user is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  insert into public.organizations (name, slug, industry_preset, base_currency, created_by, settings)
  values (
    trim(p_name),
    lower(trim(p_slug)),
    p_industry,
    upper(p_currency),
    v_user,
    jsonb_build_object(
      'features', private.industry_features(p_industry),
      'valuation_method', 'weighted_average',
      'allow_negative_stock', false
    )
  )
  returning * into v_org;

  insert into public.memberships (org_id, user_id, role) values (v_org.id, v_user, 'owner');
  insert into public.branches (org_id, code, name, created_by) values (v_org.id, 'MRK', 'Merkez', v_user);

  insert into public.document_sequences (org_id, doc_type, prefix) values
    (v_org.id, 'purchase_order', 'PO'),
    (v_org.id, 'goods_receipt', 'GR'),
    (v_org.id, 'sales_order', 'SO'),
    (v_org.id, 'shipment', 'SH'),
    (v_org.id, 'transfer', 'TR'),
    (v_org.id, 'adjustment', 'ADJ'),
    (v_org.id, 'stock_count', 'CNT'),
    (v_org.id, 'return', 'RMA'),
    (v_org.id, 'invoice', 'INV');

  return v_org;
end;
$$;

create or replace function public.next_document_number(p_org_id uuid, p_doc_type text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seq public.document_sequences;
begin
  if p_org_id not in (select private.user_org_ids()) then
    raise exception 'Forbidden' using errcode = '42501';
  end if;

  update public.document_sequences
     set next_value = next_value + 1
   where org_id = p_org_id and doc_type = p_doc_type
  returning * into v_seq;

  if not found then
    raise exception 'Unknown document type %', p_doc_type using errcode = 'P0002';
  end if;

  return v_seq.prefix || '-' || to_char(now(), 'YYYY') || '-'
      || lpad((v_seq.next_value - 1)::text, v_seq.padding, '0');
end;
$$;

revoke execute on function public.create_organization(text, text, public.industry_preset, char) from public, anon;
revoke execute on function public.next_document_number(uuid, text) from public, anon;
grant execute on function public.create_organization(text, text, public.industry_preset, char) to authenticated;
grant execute on function public.next_document_number(uuid, text) to authenticated;
