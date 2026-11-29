\set ON_ERROR_STOP on

-- Disposable PostgreSQL fixture for transactional M6 loyalty lifecycle tests.
-- This test database is created by GitHub Actions; it never connects to Supabase.
create extension if not exists pgcrypto;
create schema if not exists auth;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
end $$;

create or replace function auth.uid()
returns uuid language sql stable
as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

create type public.order_status as enum ('received', 'accepted', 'preparing', 'ready', 'completed', 'cancelled');
create type public.member_role as enum ('owner', 'manager', 'staff', 'kitchen');

create table public.tenants (id uuid primary key);
create table public.memberships (
  tenant_id uuid not null references public.tenants(id),
  user_id uuid not null,
  role public.member_role not null,
  primary key (tenant_id, user_id)
);
create table public.customers (
  id uuid primary key,
  tenant_id uuid not null references public.tenants(id),
  completed_orders_count integer not null default 0 check (completed_orders_count >= 0),
  lifetime_spend_minor bigint not null default 0 check (lifetime_spend_minor >= 0),
  loyalty_points_balance bigint not null default 0 check (loyalty_points_balance >= 0),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id)
);
create table public.orders (
  id uuid primary key,
  tenant_id uuid not null references public.tenants(id),
  customer_id uuid,
  promotion_id uuid,
  status public.order_status not null,
  total_minor bigint not null,
  subtotal_minor bigint not null default 0,
  delivery_fee_minor bigint not null default 0,
  discount_minor bigint not null default 0,
  created_at timestamptz not null default now(),
  public_reference text not null,
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, customer_id) references public.customers(tenant_id, id)
);
create table public.loyalty_points_ledger (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id),
  customer_id uuid not null,
  order_id uuid not null,
  entry_type text not null check (entry_type in ('earn', 'reversal', 'adjustment')),
  points_delta integer not null check (points_delta <> 0),
  note text not null default '',
  created_at timestamptz not null default now(),
  unique (tenant_id, order_id, entry_type),
  foreign key (tenant_id, customer_id) references public.customers(tenant_id, id),
  foreign key (tenant_id, order_id) references public.orders(tenant_id, id),
  check ((entry_type = 'earn' and points_delta > 0) or (entry_type = 'reversal' and points_delta < 0) or entry_type = 'adjustment')
);
create table public.audit_logs (
  id bigint generated always as identity primary key,
  tenant_id uuid not null,
  actor_user_id uuid,
  action text not null,
  entity_type text not null,
  entity_id text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  order_id uuid not null,
  product_name_snapshot text not null,
  quantity integer not null,
  line_total_minor bigint not null,
  created_at timestamptz not null default now()
);
create table public.promotion_redemptions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  promotion_id uuid not null,
  order_id uuid not null,
  discount_minor bigint not null,
  redeemed_at timestamptz not null default now()
);

-- B6 adds an index to promotions.created_by; model that prerequisite in the
-- disposable fixture so the real migration is executed, not merely regex-tested.
create table public.promotions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  created_by uuid,
  is_active boolean not null default false,
  created_at timestamptz not null default now()
);

-- Checkout prerequisites for exercising the real atomic-promotion migration in this disposable database.
create type public.fulfillment_type as enum ('pickup', 'delivery');
alter table public.tenants add column slug text unique;
alter table public.tenants add column status text not null default 'active';
alter table public.orders add column customer_name text;
alter table public.orders add column customer_phone text;
alter table public.orders add column fulfillment public.fulfillment_type;
alter table public.orders add column delivery_address text;
alter table public.orders add column customer_note text;
alter table public.orders add column tracking_token_hash text;
alter table public.orders alter column status set default 'received';
alter table public.orders alter column id set default gen_random_uuid();
alter table public.orders alter column public_reference set default md5(gen_random_uuid()::text);
alter table public.order_items add column product_id uuid;
alter table public.order_items add column unit_price_minor bigint not null default 0;
alter table public.promotions add column name text not null default 'Fixture promotion';
alter table public.promotions add column code text;
alter table public.promotions add column starts_at timestamptz not null default (now() - interval '1 day');
alter table public.promotions add column ends_at timestamptz;
alter table public.promotions add column minimum_subtotal_minor integer not null default 0;
alter table public.promotions add column usage_limit integer;
alter table public.promotions add column usage_count integer not null default 0;
alter table public.promotions add column per_customer_limit integer not null default 1;
alter table public.promotions add column discount_type text not null default 'fixed';
alter table public.promotions add column discount_value integer not null default 100;
alter table public.promotions add column maximum_discount_minor integer;
alter table public.promotions add column updated_at timestamptz not null default now();
alter table public.promotion_redemptions add column customer_id uuid;
create table public.products (
  id uuid primary key,
  tenant_id uuid not null references public.tenants(id),
  name text not null,
  price_minor integer not null check (price_minor >= 0),
  status text not null default 'published'
);
create or replace function public.normalize_customer_phone(p_phone text)
returns text language sql immutable
set search_path = ''
as $$
  select regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g')
$$;

create or replace function public.apply_loyalty_ledger_balance()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  update public.customers
  set loyalty_points_balance = loyalty_points_balance + new.points_delta,
      updated_at = pg_catalog.now()
  where tenant_id = new.tenant_id and id = new.customer_id;
  return new;
end;
$$;
create trigger loyalty_ledger_update_balance
after insert on public.loyalty_points_ledger
for each row execute function public.apply_loyalty_ledger_balance();

\ir ../../supabase/migrations/20261128232000_m6_customer_aggregate_lifecycle.sql
drop trigger if exists orders_apply_loyalty_transition on public.orders;
create trigger orders_apply_loyalty_transition
after update of status on public.orders
for each row execute function public.apply_order_loyalty_transition();

\ir ../../supabase/migrations/20261128234000_m6_post_completion_cancellation_audit.sql
drop trigger if exists orders_audit_status_change on public.orders;
create trigger orders_audit_status_change
after update of status on public.orders
for each row execute function public.audit_order_status_change();

\ir ../../supabase/migrations/20261128235000_m6_loyalty_balance_and_spend_safety.sql
\ir ../../supabase/migrations/20261128231000_m6_atomic_checkout_promotions.sql
\ir ../../supabase/migrations/20261129060000_b6_tenant_analytics.sql

-- Seed isolated tenant, owner, customers and orders.
insert into public.tenants (id, slug, status) values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'tenant-a', 'active'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'tenant-b', 'active');
insert into public.memberships values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111', 'owner'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '22222222-2222-4222-8222-222222222222', 'owner');
insert into public.customers (id, tenant_id) values
 ('cccccccc-cccc-4ccc-8ccc-ccccccccccc1', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
 ('cccccccc-cccc-4ccc-8ccc-ccccccccccc2', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
 ('dddddddd-dddd-4ddd-8ddd-ddddddddddd1', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
insert into public.orders (id, tenant_id, customer_id, status, total_minor, public_reference) values
 ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1', 'received', 25000, 'M6-PARTIAL'),
 ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2', 'received', 35000, 'M6-FULL'),
 ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee3', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1', 'received', 20000, 'M6-TENANT-B');

select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', false);

-- Partial reversal: earn 2, spend 1, cancel; only the remaining point is reversed.
select public.transition_order_status('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'accepted');
select public.transition_order_status('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'preparing');
select public.transition_order_status('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'ready');
select public.transition_order_status('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'completed');
insert into public.loyalty_points_ledger (tenant_id, customer_id, order_id, entry_type, points_delta, note)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1', 'adjustment', -1, 'Simular utilização de um ponto');
select public.transition_order_status('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'cancelled');

do $$
declare v_balance bigint; v_count integer; v_spend bigint; v_reversal integer; v_note text;
begin
  select loyalty_points_balance, completed_orders_count, lifetime_spend_minor
    into v_balance, v_count, v_spend from public.customers
    where id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';
  select points_delta, note into v_reversal, v_note from public.loyalty_points_ledger
    where order_id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1' and entry_type = 'reversal';
  if v_balance <> 0 then raise exception 'partial reversal balance expected 0, got %', v_balance; end if;
  if v_count <> 0 then raise exception 'completed count expected 0, got %', v_count; end if;
  if v_spend <> 25000 then raise exception 'lifetime spend must remain 25000 without refund, got %', v_spend; end if;
  if v_reversal <> -1 then raise exception 'partial reversal expected -1, got %', v_reversal; end if;
  if v_note not like 'Reversão parcial:%' then raise exception 'partial reversal note missing: %', v_note; end if;
  if exists (select 1 from public.loyalty_points_ledger where order_id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1' and entry_type = 'reversal' and points_delta = 0) then
    raise exception 'zero-delta reversal must not exist';
  end if;
  if not exists (select 1 from public.audit_logs where entity_id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1' and metadata->>'post_completion_correction' = 'true' and metadata->>'monetary_refund_issued' = 'false') then
    raise exception 'post-completion cancellation audit metadata missing';
  end if;
end $$;

-- Full reversal: earn 3 points and cancel without spending them.
select public.transition_order_status('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'accepted');
select public.transition_order_status('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'preparing');
select public.transition_order_status('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'ready');
select public.transition_order_status('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'completed');
select public.transition_order_status('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'cancelled');

do $$
declare v_balance bigint; v_reversal integer;
begin
  select loyalty_points_balance into v_balance from public.customers where id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2';
  select points_delta into v_reversal from public.loyalty_points_ledger where order_id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2' and entry_type = 'reversal';
  if v_balance <> 0 then raise exception 'full reversal balance expected 0, got %', v_balance; end if;
  if v_reversal <> -3 then raise exception 'full reversal expected -3, got %', v_reversal; end if;
end $$;

-- Zero available points: earn one point, spend it, then cancel; no reversal row is allowed.
insert into public.customers (id, tenant_id)
values ('cccccccc-cccc-4ccc-8ccc-ccccccccccc3', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
insert into public.orders (id, tenant_id, customer_id, status, total_minor, public_reference)
values ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee4', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'cccccccc-cccc-4ccc-8ccc-ccccccccccc3', 'received', 10000, 'M6-ZERO');
select public.transition_order_status('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee4', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'accepted');
select public.transition_order_status('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee4', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'preparing');
select public.transition_order_status('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee4', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'ready');
select public.transition_order_status('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee4', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'completed');
insert into public.loyalty_points_ledger (tenant_id, customer_id, order_id, entry_type, points_delta, note)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'cccccccc-cccc-4ccc-8ccc-ccccccccccc3', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee4', 'adjustment', -1, 'Simular utilização do único ponto');
select public.transition_order_status('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee4', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'cancelled');
do $$
declare v_balance bigint;
begin
  select loyalty_points_balance into v_balance from public.customers where id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc3';
  if v_balance <> 0 then raise exception 'zero-available scenario balance expected 0, got %', v_balance; end if;
  if exists (select 1 from public.loyalty_points_ledger where order_id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee4' and entry_type = 'reversal') then
    raise exception 'zero-available scenario must not create a reversal row';
  end if;
end $$;

-- Repeated cancellation is rejected and cannot create a duplicate reversal.
do $$
declare v_ok boolean; v_reversals integer;
begin
  v_ok := public.transition_order_status('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'cancelled');
  if v_ok then raise exception 'duplicate cancellation unexpectedly succeeded'; end if;
  select count(*) into v_reversals from public.loyalty_points_ledger where order_id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2' and entry_type = 'reversal';
  if v_reversals <> 1 then raise exception 'reversal idempotency failed, count %', v_reversals; end if;
end $$;

-- Cross-tenant attempt must be rejected and must not mutate Tenant B's order.
do $$
declare v_ok boolean; v_status public.order_status;
begin
  v_ok := public.transition_order_status('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee3', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'cancelled');
  if v_ok then raise exception 'cross-tenant transition unexpectedly succeeded'; end if;
  select status into v_status from public.orders where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee3';
  if v_status <> 'received' then raise exception 'cross-tenant order status changed to %', v_status; end if;
end $$;

-- B6 analytics: aggregation is tenant-scoped, uses completed net sales, and respects Maputo day boundaries.
insert into public.orders (
  id, tenant_id, customer_id, status, total_minor, subtotal_minor, delivery_fee_minor, discount_minor, public_reference
) values (
  'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee5',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
  'completed', 9000, 10000, 0, 1000, 'B6-ANALYTICS'
);
insert into public.order_items (tenant_id, order_id, product_name_snapshot, quantity, line_total_minor)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee5', 'Prato de teste', 2, 10000);
insert into public.promotion_redemptions (tenant_id, promotion_id, order_id, discount_minor)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'ffffffff-ffff-4fff-8fff-ffffffffffff', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee5', 1000);
insert into public.loyalty_points_ledger (tenant_id, customer_id, order_id, entry_type, points_delta, note)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee5', 'earn', 1, 'Ponto de teste B6');

do $b6$
declare v jsonb; v_denied boolean := false;
begin
  v := public.get_tenant_analytics('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', current_date, current_date);
  if (v #>> '{summary,net_minor}')::bigint <> 9000 then
    raise exception 'B6 net sales expected 9000, got %', v #>> '{summary,net_minor}';
  end if;
  if (v #>> '{summary,gross_minor}')::bigint <> 10000 then
    raise exception 'B6 gross sales expected 10000, got %', v #>> '{summary,gross_minor}';
  end if;
  if (v #>> '{summary,discount_minor}')::bigint <> 1000 then
    raise exception 'B6 discount expected 1000, got %', v #>> '{summary,discount_minor}';
  end if;
  if (v #>> '{promotions,redemptions}')::bigint <> 1 then
    raise exception 'B6 promotion redemptions expected 1, got %', v #>> '{promotions,redemptions}';
  end if;
  if (v #>> '{loyalty,net_points}')::bigint <> 1 then
    raise exception 'B6 net loyalty points expected 1, got %', v #>> '{loyalty,net_points}';
  end if;
  if jsonb_array_length(v->'daily') <> 1 or jsonb_array_length(v->'top_products') <> 1 then
    raise exception 'B6 daily series or top products are missing';
  end if;
  begin
    perform public.get_tenant_analytics('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', current_date, current_date);
  exception when insufficient_privilege then
    v_denied := true;
  end;
  if not v_denied then raise exception 'B6 cross-tenant analytics access was not rejected'; end if;

  -- Reject windows longer than 366 inclusive days (difference greater than 365).
  v_denied := false;
  begin
    perform public.get_tenant_analytics(
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      current_date - 366,
      current_date
    );
  exception when invalid_parameter_value then
    v_denied := true;
  end;
  if not v_denied then raise exception 'B6 query window longer than 366 days was not rejected'; end if;

  -- Staff membership is not sufficient for business analytics.
  update public.memberships set role = 'staff'
  where tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
    and user_id = '11111111-1111-4111-8111-111111111111';
  v_denied := false;
  begin
    perform public.get_tenant_analytics(
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      current_date,
      current_date
    );
  exception when insufficient_privilege then
    v_denied := true;
  end;
  if not v_denied then raise exception 'B6 staff analytics access was not rejected'; end if;
end $b6$;


-- Exercise the real atomic checkout promotion RPC against isolated fixture data.
insert into public.products (id, tenant_id, name, price_minor, status) values
 ('abababab-abab-4bab-8bab-abababababab', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Fixture product A', 2500, 'published'),
 ('bcbcbcbc-bcbc-4bcb-8bcb-bcbcbcbcbcbc', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Fixture product B', 2500, 'published');
insert into public.promotions (
  id, tenant_id, code, name, discount_type, discount_value,
  minimum_subtotal_minor, usage_limit, usage_count, per_customer_limit,
  is_active, starts_at, ends_at
) values (
 'cdcdcdcd-cdcd-4dcd-8dcd-cdcdcdcdcdcd',
 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
 'SAVE20', 'Fixture discount', 'fixed', 2000, 0, 2, 0, 1,
 true, now() - interval '1 day', now() + interval '1 day'
);

do $m6checkout$
declare
  v_order record;
  v_denied boolean;
  v_before integer;
  v_after integer;
begin
  select * into v_order from public.create_public_order(
    'tenant-a', 'Customer One', '+258 84 123 4567', 'pickup', null, '',
    '[{"productId":"abababab-abab-4bab-8bab-abababababab","quantity":2}]'::jsonb,
    repeat('a',64), 'save20'
  );
  if v_order.total_minor <> 3000 or v_order.discount_minor <> 2000 then
    raise exception 'M6 checkout discount mismatch: total %, discount %', v_order.total_minor, v_order.discount_minor;
  end if;
  if (select usage_count from public.promotions where id = 'cdcdcdcd-cdcd-4dcd-8dcd-cdcdcdcdcdcd') <> 1 then
    raise exception 'M6 promotion usage_count was not incremented exactly once';
  end if;

  select count(*) into v_before from public.orders;
  v_denied := false;
  begin
    perform * from public.create_public_order(
      'tenant-a', 'Customer One', '+258 84 123 4567', 'pickup', null, '',
      '[{"productId":"abababab-abab-4bab-8bab-abababababab","quantity":2}]'::jsonb,
      repeat('b',64), 'SAVE20'
    );
  exception when invalid_parameter_value then
    v_denied := sqlerrm = 'promotion_customer_limit';
  end;
  if not v_denied then raise exception 'M6 per-customer coupon limit was not enforced'; end if;
  select count(*) into v_after from public.orders;
  if v_after <> v_before then raise exception 'M6 rejected coupon left a partial order'; end if;

  select * into v_order from public.create_public_order(
    'tenant-a', 'Customer Two', '+258 82 765 4321', 'pickup', null, '',
    '[{"productId":"abababab-abab-4bab-8bab-abababababab","quantity":2}]'::jsonb,
    repeat('c',64), 'SAVE20'
  );
  if v_order.discount_minor <> 2000 then raise exception 'M6 second eligible customer did not receive promotion'; end if;

  v_denied := false;
  begin
    perform * from public.create_public_order(
      'tenant-a', 'Customer Three', '+258 86 111 2222', 'pickup', null, '',
      '[{"productId":"abababab-abab-4bab-8bab-abababababab","quantity":2}]'::jsonb,
      repeat('d',64), 'SAVE20'
    );
  exception when invalid_parameter_value then
    v_denied := sqlerrm = 'promotion_usage_limit';
  end;
  if not v_denied then raise exception 'M6 global coupon usage limit was not enforced'; end if;

  v_denied := false;
  begin
    perform * from public.create_public_order(
      'tenant-b', 'Tenant B Customer', '+258 87 111 2222', 'pickup', null, '',
      '[{"productId":"bcbcbcbc-bcbc-4bcb-8bcb-bcbcbcbcbcbc","quantity":2}]'::jsonb,
      repeat('e',64), 'SAVE20'
    );
  exception when invalid_parameter_value then
    v_denied := sqlerrm = 'promotion_unavailable';
  end;
  if not v_denied then raise exception 'M6 cross-tenant promotion access was not rejected'; end if;
end $m6checkout$;

select 'M6 and B6 transactional scenarios passed' as result;
