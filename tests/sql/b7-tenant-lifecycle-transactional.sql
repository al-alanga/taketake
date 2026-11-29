\set ON_ERROR_STOP on

-- Disposable PostgreSQL fixture for B7 tenant lifecycle; never connects to production.
create schema if not exists auth;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;

create type public.tenant_status as enum ('trial', 'active', 'suspended', 'closed');
create type public.member_role as enum ('owner', 'manager', 'staff', 'kitchen');
create type public.order_status as enum ('received', 'accepted', 'preparing', 'ready', 'completed', 'cancelled');
create or replace function auth.uid()
returns uuid language sql stable
as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

create table public.tenants (
  id uuid primary key,
  name text not null,
  status public.tenant_status not null default 'trial',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.platform_admins (user_id uuid primary key);
create table public.orders (id uuid primary key, tenant_id uuid not null references public.tenants(id), status public.order_status not null, updated_at timestamptz not null default now());
create table public.memberships (tenant_id uuid not null references public.tenants(id), user_id uuid not null, role public.member_role not null, primary key (tenant_id,user_id));
create table public.audit_logs (
  id bigint generated always as identity primary key,
  tenant_id uuid,
  actor_user_id uuid,
  action text not null,
  entity_type text not null,
  entity_id text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

\ir ../../supabase/migrations/0014_guard_order_status_transition.sql
\ir ../../supabase/migrations/20261129100000_b7_platform_tenant_lifecycle.sql
\ir ../../supabase/migrations/20261129140000_b7_enforce_tenant_lifecycle.sql

insert into public.tenants (id, name, status)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'B7 fixture', 'trial');
insert into public.orders (id,tenant_id,status) values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','received');
insert into public.platform_admins (user_id)
values ('11111111-1111-4111-8111-111111111111');
insert into public.memberships (tenant_id,user_id,role)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','owner');

do $$
begin
  if has_function_privilege('anon', 'public.admin_set_tenant_status(uuid,public.tenant_status)', 'EXECUTE') then
    raise exception 'anon must not execute tenant lifecycle function';
  end if;
  if not has_function_privilege('authenticated', 'public.admin_set_tenant_status(uuid,public.tenant_status)', 'EXECUTE') then
    raise exception 'authenticated role must be granted function execute (function enforces platform role internally)';
  end if;
end $$;

-- Tenant roles may operate only while the tenant is trial or active.
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', false);
do $$
begin
  if not public.has_tenant_role('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', array['owner']::public.member_role[]) then
    raise exception 'owner role should be operational in trial status';
  end if;
end $$;

-- Active tenant can transition orders through the guarded RPC.
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', false);
do $$
begin
  if not public.transition_order_status('cccccccc-cccc-4ccc-8ccc-cccccccccccc','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','accepted') then
    raise exception 'active tenant should be able to transition an order';
  end if;
end $$;

-- Signed-in user without platform-admin membership must be rejected.
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', false);
do $$
begin
  perform public.admin_set_tenant_status('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'active');
  raise exception 'non-admin status mutation unexpectedly succeeded';
exception when sqlstate '42501' then
  null;
end $$;
do $$ begin
  if (select status from public.tenants where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') <> 'trial' then
    raise exception 'unauthorized mutation changed tenant status';
  end if;
  if exists (select 1 from public.audit_logs where action = 'platform.tenant_status_changed') then
    raise exception 'unauthorized mutation wrote audit event';
  end if;
end $$;

-- Platform admin mutation changes state and writes exactly one audit row.
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', false);
do $$
declare v_result jsonb;
begin
  v_result := public.admin_set_tenant_status('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'active');
  if v_result->>'changed' <> 'true' or v_result->>'previous_status' <> 'trial' or v_result->>'status' <> 'active' then
    raise exception 'unexpected first mutation result: %', v_result;
  end if;
  if (select status from public.tenants where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') <> 'active' then
    raise exception 'tenant status did not change';
  end if;
  if not public.has_tenant_role('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', array['owner']::public.member_role[]) then
    raise exception 'active tenant should retain operational owner role';
  end if;
  if not public.transition_order_status('cccccccc-cccc-4ccc-8ccc-cccccccccccc','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','preparing') then
    raise exception 'active tenant should be able to transition an order';
  end if;
  if (select count(*) from public.audit_logs where action = 'platform.tenant_status_changed') <> 1 then
    raise exception 'expected exactly one audit row for a state change';
  end if;
  if not exists (
    select 1 from public.audit_logs
    where action = 'platform.tenant_status_changed'
      and actor_user_id = '11111111-1111-4111-8111-111111111111'
      and metadata->>'previous_status' = 'trial'
      and metadata->>'new_status' = 'active'
  ) then raise exception 'audit event missing actor or previous/new status'; end if;

  v_result := public.admin_set_tenant_status('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'active');
  if v_result->>'changed' <> 'false' then raise exception 'same-status retry should be idempotent: %', v_result; end if;
  if (select count(*) from public.audit_logs where action = 'platform.tenant_status_changed') <> 1 then
    raise exception 'idempotent retry must not duplicate audit events';
  end if;
end $$;

-- Continue through suspension and closure; every real transition is audited exactly once.
do $$
declare v_result jsonb;
begin
  v_result := public.admin_set_tenant_status('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'suspended');
  if v_result->>'changed' <> 'true' or v_result->>'previous_status' <> 'active' then
    raise exception 'active to suspended transition failed: %', v_result;
  end if;
  if public.has_tenant_role('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', array['owner']::public.member_role[]) then
    raise exception 'suspended tenant must not retain operational owner role';
  end if;
  if public.transition_order_status('cccccccc-cccc-4ccc-8ccc-cccccccccccc','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','ready') then
    raise exception 'suspended tenant must not transition an order';
  end if;
  if (select status from public.orders where id='cccccccc-cccc-4ccc-8ccc-cccccccccccc') <> 'preparing' then
    raise exception 'suspended tenant order status changed unexpectedly';
  end if;
  v_result := public.admin_set_tenant_status('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'closed');
  if v_result->>'changed' <> 'true' or v_result->>'previous_status' <> 'suspended' then
    raise exception 'suspended to closed transition failed: %', v_result;
  end if;
  if (select status from public.tenants where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') <> 'closed' then
    raise exception 'final tenant status should be closed';
  end if;
  if public.has_tenant_role('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', array['owner']::public.member_role[]) then
    raise exception 'closed tenant must not retain operational owner role';
  end if;

  if (select count(*) from public.audit_logs where action = 'platform.tenant_status_changed') <> 3 then
    raise exception 'expected exactly three audit events for three real state transitions';
  end if;
  if not exists (
    select 1 from public.audit_logs
    where action = 'platform.tenant_status_changed'
      and metadata->>'previous_status' = 'active'
      and metadata->>'new_status' = 'suspended'
  ) then raise exception 'active-to-suspended audit event missing'; end if;
  if not exists (
    select 1 from public.audit_logs
    where action = 'platform.tenant_status_changed'
      and metadata->>'previous_status' = 'suspended'
      and metadata->>'new_status' = 'closed'
  ) then raise exception 'suspended-to-closed audit event missing'; end if;
  v_result := public.admin_set_tenant_status('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'closed');
  if v_result->>'changed' <> 'false' then raise exception 'closed status retry should be idempotent'; end if;
  if (select count(*) from public.audit_logs where action = 'platform.tenant_status_changed') <> 3 then
    raise exception 'same-status retry must not duplicate audit events';
  end if;
end $$;

-- A failed audit insert must roll back the tenant status update in the same transaction.
create or replace function public.b7_reject_lifecycle_audit()
returns trigger language plpgsql as $$
begin
  if new.action = 'platform.tenant_status_changed' then
    raise exception 'forced audit failure for atomicity test' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger b7_reject_lifecycle_audit
before insert on public.audit_logs
for each row execute function public.b7_reject_lifecycle_audit();

do $$
begin
  perform public.admin_set_tenant_status('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'active');
  raise exception 'expected audit failure was not raised';
exception when check_violation then
  null;
end $$;

do $$
begin
  if (select status from public.tenants where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') <> 'closed' then
    raise exception 'tenant status must roll back when its audit insert fails';
  end if;
  if (select count(*) from public.audit_logs where action = 'platform.tenant_status_changed') <> 3 then
    raise exception 'failed transition must not leave an audit event';
  end if;
end $$;

drop trigger b7_reject_lifecycle_audit on public.audit_logs;
drop function public.b7_reject_lifecycle_audit();

-- Suspended tenants must not pass the guarded order transition RPC.
update public.tenants set status = 'suspended' where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
do $
begin
  if public.transition_order_status(
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'accepted'
  ) then
    raise exception 'suspended tenant must not transition orders';
  end if;
  if (select status from public.orders where id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc') <> 'received' then
    raise exception 'suspended tenant order status must remain unchanged';
  end if;
end $;

update public.tenants set status = 'active' where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

-- Missing tenant must return P0002 without creating an audit record.
do $$
begin
  perform public.admin_set_tenant_status('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'closed');
  raise exception 'missing tenant unexpectedly accepted';
exception when sqlstate 'P0002' then
  null;
end $$;

select 'B7 tenant lifecycle transactional scenarios passed' as result;
