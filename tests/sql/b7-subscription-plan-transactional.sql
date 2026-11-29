\set ON_ERROR_STOP on

-- Disposable PostgreSQL fixture for B7 plan maintenance; never connects to production.
create schema if not exists auth;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;
create or replace function auth.uid()
returns uuid language sql stable
as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

create table public.platform_admins (user_id uuid primary key);
create table public.subscription_plans (
  code text primary key,
  name text not null,
  amount_minor integer not null,
  currency text not null default 'MZN',
  interval_months smallint not null,
  features jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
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

\ir ../../supabase/migrations/20261129120000_b7_subscription_plan_admin.sql

insert into public.subscription_plans (code, name, amount_minor, interval_months)
values ('starter', 'Starter', 10000, 1);
insert into public.platform_admins (user_id)
values ('11111111-1111-4111-8111-111111111111');

do $$ begin
  if has_function_privilege('anon', 'public.admin_update_subscription_plan(text,text,integer,smallint,boolean)', 'EXECUTE') then
    raise exception 'anon must not execute plan maintenance';
  end if;
  if not has_function_privilege('authenticated', 'public.admin_update_subscription_plan(text,text,integer,smallint,boolean)', 'EXECUTE') then
    raise exception 'authenticated must be granted function execute';
  end if;
end $$;

-- No authenticated user or non-admin can mutate plans.
select set_config('request.jwt.claim.sub', '', false);
do $$ begin
  perform public.admin_update_subscription_plan('starter','Starter Plus',12000,1::smallint,true);
  raise exception 'anonymous call unexpectedly succeeded';
exception when sqlstate '42501' then null;
end $$;
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', false);
do $$ begin
  perform public.admin_update_subscription_plan('starter','Starter Plus',12000,1::smallint,true);
  raise exception 'non-admin call unexpectedly succeeded';
exception when sqlstate '42501' then null;
end $$;
do $$ begin
  if (select amount_minor from public.subscription_plans where code='starter') <> 10000 then
    raise exception 'unauthorized plan mutation changed price';
  end if;
  if exists (select 1 from public.audit_logs where action='platform.subscription_plan_updated') then
    raise exception 'unauthorized plan mutation wrote audit';
  end if;
end $$;

-- Valid admin change updates plan and emits a single audit event.
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', false);
do $$
declare v jsonb;
begin
  v := public.admin_update_subscription_plan('starter','Starter Plus',12500,3::smallint,false);
  if v->>'changed' <> 'true' then raise exception 'expected plan update: %', v; end if;
  if not exists (select 1 from public.subscription_plans where code='starter' and name='Starter Plus' and amount_minor=12500 and interval_months=3 and not is_active) then
    raise exception 'plan data was not updated';
  end if;
  if (select count(*) from public.audit_logs where action='platform.subscription_plan_updated') <> 1 then
    raise exception 'expected one audit event';
  end if;
  if not exists (select 1 from public.audit_logs where actor_user_id='11111111-1111-4111-8111-111111111111' and entity_id='starter' and metadata->>'previous_name'='Starter' and metadata->>'new_name'='Starter Plus' and metadata->>'previous_amount_minor'='10000' and metadata->>'new_amount_minor'='12500') then
    raise exception 'audit event missing actor or previous/new values';
  end if;
  v := public.admin_update_subscription_plan('starter','Starter Plus',12500,3::smallint,false);
  if v->>'changed' <> 'false' then raise exception 'same-value retry should be idempotent: %', v; end if;
  if (select count(*) from public.audit_logs where action='platform.subscription_plan_updated') <> 1 then
    raise exception 'idempotent retry duplicated audit';
  end if;
end $$;

do $$ begin
  perform public.admin_update_subscription_plan('missing','Missing',100,1::smallint,true);
  raise exception 'missing plan unexpectedly accepted';
exception when sqlstate 'P0002' then null;
end $$;

do $$ begin
  perform public.admin_update_subscription_plan('starter','X',-1,2::smallint,true);
  raise exception 'invalid plan data unexpectedly accepted';
exception when sqlstate '22023' then null;
end $$;

select 'B7 subscription plan transactional scenarios passed' as result;
