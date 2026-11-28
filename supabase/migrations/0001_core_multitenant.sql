-- TakeTake core schema. Apply through Supabase migrations after reviewing project settings.
-- All tenant-owned rows are protected by RLS. Never disable RLS in production.

create extension if not exists pgcrypto;

create type public.member_role as enum ('owner', 'manager', 'staff', 'kitchen');
create type public.tenant_status as enum ('trial', 'active', 'suspended', 'closed');
create type public.product_status as enum ('draft', 'published', 'archived');
create type public.order_status as enum ('received', 'accepted', 'preparing', 'ready', 'completed', 'cancelled');
create type public.fulfillment_type as enum ('pickup', 'delivery');

create table public.tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  status public.tenant_status not null default 'trial',
  timezone text not null default 'Africa/Maputo',
  currency char(3) not null default 'MZN' check (currency = 'MZN'),
  brand jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.memberships (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.member_role not null default 'staff',
  created_at timestamptz not null default now(),
  primary key (tenant_id, user_id)
);

create table public.locations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 120),
  address text,
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (tenant_id, id)
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (tenant_id, id),
  unique (tenant_id, name)
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  category_id uuid,
  name text not null check (length(trim(name)) between 1 and 140),
  description text not null default '',
  image_url text,
  price_minor integer not null check (price_minor >= 0),
  status public.product_status not null default 'draft',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  constraint products_category_tenant_fk
    foreign key (tenant_id, category_id) references public.categories(tenant_id, id)
    on delete set null (category_id)
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete restrict,
  location_id uuid,
  public_reference text not null unique default upper(substr(encode(gen_random_bytes(8), 'hex'), 1, 10)),
  tracking_token_hash text not null unique,
  customer_name text not null check (length(trim(customer_name)) between 2 and 120),
  customer_phone text not null check (length(trim(customer_phone)) between 5 and 40),
  fulfillment public.fulfillment_type not null,
  delivery_address text,
  customer_note text not null default '',
  status public.order_status not null default 'received',
  currency char(3) not null default 'MZN' check (currency = 'MZN'),
  subtotal_minor integer not null check (subtotal_minor >= 0),
  delivery_fee_minor integer not null default 0 check (delivery_fee_minor >= 0),
  total_minor integer not null check (total_minor = subtotal_minor + delivery_fee_minor),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  constraint orders_location_tenant_fk
    foreign key (tenant_id, location_id) references public.locations(tenant_id, id)
    on delete set null (location_id),
  check (fulfillment <> 'delivery' or nullif(trim(delivery_address), '') is not null)
);

create index orders_tenant_status_created_idx on public.orders (tenant_id, status, created_at desc);
create index products_tenant_status_sort_idx on public.products (tenant_id, status, sort_order);
create index memberships_user_idx on public.memberships (user_id, tenant_id);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  product_id uuid,
  product_name_snapshot text not null,
  unit_price_minor integer not null check (unit_price_minor >= 0),
  quantity integer not null check (quantity between 1 and 99),
  line_total_minor integer not null check (line_total_minor = unit_price_minor * quantity),
  created_at timestamptz not null default now(),
  constraint order_items_order_tenant_fk
    foreign key (tenant_id, order_id) references public.orders(tenant_id, id) on delete cascade,
  constraint order_items_product_tenant_fk
    foreign key (tenant_id, product_id) references public.products(tenant_id, id) on delete set null (product_id)
);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  tenant_id uuid references public.tenants(id) on delete set null,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null check (length(action) between 1 and 120),
  entity_type text not null check (length(entity_type) between 1 and 80),
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.is_tenant_member(target_tenant uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.tenant_id = target_tenant and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.has_tenant_role(target_tenant uuid, allowed_roles public.member_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.tenant_id = target_tenant
      and m.user_id = (select auth.uid())
      and m.role = any(allowed_roles)
  );
$$;

revoke all on function public.is_tenant_member(uuid) from public;
revoke all on function public.has_tenant_role(uuid, public.member_role[]) from public;
grant execute on function public.is_tenant_member(uuid) to authenticated;
grant execute on function public.has_tenant_role(uuid, public.member_role[]) to authenticated;

alter table public.tenants enable row level security;
alter table public.memberships enable row level security;
alter table public.locations enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.audit_logs enable row level security;

create policy tenants_select_member on public.tenants
  for select to authenticated using (public.is_tenant_member(id));
create policy tenants_update_admin on public.tenants
  for update to authenticated
  using (public.has_tenant_role(id, array['owner','manager']::public.member_role[]))
  with check (public.has_tenant_role(id, array['owner','manager']::public.member_role[]));

create policy memberships_select_same_tenant on public.memberships
  for select to authenticated using (public.is_tenant_member(tenant_id));
create policy memberships_manage_owner on public.memberships
  for all to authenticated
  using (public.has_tenant_role(tenant_id, array['owner']::public.member_role[]))
  with check (public.has_tenant_role(tenant_id, array['owner']::public.member_role[]));

create policy locations_select_member on public.locations
  for select to authenticated using (public.is_tenant_member(tenant_id));
create policy locations_manage_admin on public.locations
  for all to authenticated
  using (public.has_tenant_role(tenant_id, array['owner','manager']::public.member_role[]))
  with check (public.has_tenant_role(tenant_id, array['owner','manager']::public.member_role[]));

create policy categories_select_member on public.categories
  for select to authenticated using (public.is_tenant_member(tenant_id));
create policy categories_manage_admin on public.categories
  for all to authenticated
  using (public.has_tenant_role(tenant_id, array['owner','manager']::public.member_role[]))
  with check (public.has_tenant_role(tenant_id, array['owner','manager']::public.member_role[]));

create policy products_select_member on public.products
  for select to authenticated using (public.is_tenant_member(tenant_id));
create policy products_manage_admin on public.products
  for all to authenticated
  using (public.has_tenant_role(tenant_id, array['owner','manager']::public.member_role[]))
  with check (public.has_tenant_role(tenant_id, array['owner','manager']::public.member_role[]));

create policy orders_select_member on public.orders
  for select to authenticated using (public.is_tenant_member(tenant_id));
create policy orders_update_operations on public.orders
  for update to authenticated
  using (public.has_tenant_role(tenant_id, array['owner','manager','staff','kitchen']::public.member_role[]))
  with check (public.has_tenant_role(tenant_id, array['owner','manager','staff','kitchen']::public.member_role[]));

create policy order_items_select_member on public.order_items
  for select to authenticated using (public.is_tenant_member(tenant_id));
create policy audit_logs_select_admin on public.audit_logs
  for select to authenticated
  using (tenant_id is not null and public.has_tenant_role(tenant_id, array['owner','manager']::public.member_role[]));

-- Intentionally no anonymous policies and no client insert policies for orders/order_items.
-- Public storefront reads and checkout must be exposed via validated server-side functions/API
-- that derive tenant, verify published products and recalculate all prices on the server.
-- Never expose tracking_token_hash; give customers a random tracking token only once.
