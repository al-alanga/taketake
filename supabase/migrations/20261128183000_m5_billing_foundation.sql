-- M5 billing foundation: subscription lifecycle, payment ledger and webhook idempotency.
begin;

do $$ begin create type public.subscription_status as enum ('trialing', 'active', 'past_due', 'cancelled', 'expired'); exception when duplicate_object then null; end $$;
do $$ begin create type public.billing_payment_method as enum ('mpesa_api', 'mpesa_manual', 'emola_manual', 'bank_transfer'); exception when duplicate_object then null; end $$;
do $$ begin create type public.billing_payment_status as enum ('pending', 'submitted', 'confirmed', 'rejected', 'failed', 'refunded'); exception when duplicate_object then null; end $$;
do $$ begin create type public.billing_webhook_status as enum ('received', 'processed', 'ignored', 'failed'); exception when duplicate_object then null; end $$;

create table if not exists public.subscription_plans (
  code text primary key check (code ~ '^[a-z][a-z0-9_-]{1,39}$'),
  name text not null check (length(trim(name)) between 2 and 80),
  amount_minor integer not null check (amount_minor >= 0),
  currency char(3) not null default 'MZN' check (currency = 'MZN'),
  interval_months smallint not null default 1 check (interval_months in (1, 12)),
  features jsonb not null default '[]'::jsonb check (jsonb_typeof(features) = 'array'),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.subscription_plans (code, name, amount_minor, currency, interval_months, features)
values ('commerce', 'Commerce', 199000, 'MZN', 1, '[]'::jsonb), ('growth', 'Growth', 349000, 'MZN', 1, '[]'::jsonb)
on conflict (code) do nothing;

create table if not exists public.tenant_subscriptions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete restrict,
  plan_code text not null references public.subscription_plans(code) on delete restrict,
  status public.subscription_status not null default 'trialing',
  billing_interval_months smallint not null default 1 check (billing_interval_months in (1, 12)),
  current_period_start timestamptz,
  current_period_end timestamptz,
  trial_ends_at timestamptz,
  cancel_at_period_end boolean not null default false,
  cancelled_at timestamptz,
  provider text check (provider is null or provider in ('mpesa', 'emola', 'bank_transfer', 'manual')),
  provider_customer_reference text,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  check (current_period_end is null or current_period_start is null or current_period_end > current_period_start)
);
create index if not exists tenant_subscriptions_tenant_status_idx on public.tenant_subscriptions (tenant_id, status, created_at desc);
create index if not exists tenant_subscriptions_period_end_idx on public.tenant_subscriptions (status, current_period_end) where status in ('active', 'past_due', 'trialing');

create table if not exists public.billing_payments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete restrict,
  subscription_id uuid,
  amount_minor integer not null check (amount_minor > 0),
  currency char(3) not null default 'MZN' check (currency = 'MZN'),
  method public.billing_payment_method not null,
  status public.billing_payment_status not null default 'pending',
  provider text check (provider is null or provider in ('mpesa', 'emola', 'bank_transfer', 'manual')),
  provider_reference text,
  idempotency_key text not null unique check (length(idempotency_key) between 12 and 200),
  proof_storage_path text,
  submitted_by uuid references auth.users(id) on delete set null,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  failure_code text,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint billing_payments_subscription_tenant_fk foreign key (tenant_id, subscription_id) references public.tenant_subscriptions(tenant_id, id) on delete restrict,
  check ((status <> 'confirmed') or reviewed_at is not null or provider = 'mpesa'),
  check ((method not in ('mpesa_manual', 'emola_manual', 'bank_transfer')) or status <> 'submitted' or proof_storage_path is not null)
);
create index if not exists billing_payments_tenant_created_idx on public.billing_payments (tenant_id, created_at desc);
create index if not exists billing_payments_status_created_idx on public.billing_payments (status, created_at desc);
create unique index if not exists billing_payments_provider_reference_uidx on public.billing_payments (provider, provider_reference) where provider is not null and provider_reference is not null;

create table if not exists public.billing_webhook_events (
  id bigint generated always as identity primary key,
  provider text not null check (provider in ('mpesa', 'emola')),
  provider_event_id text not null check (length(provider_event_id) between 1 and 200),
  payload_sha256 text not null check (payload_sha256 ~ '^[a-f0-9]{64}$'),
  signature_verified boolean not null default false,
  status public.billing_webhook_status not null default 'received',
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  error_code text,
  unique (provider, provider_event_id),
  check (status <> 'processed' or (signature_verified and processed_at is not null))
);
create index if not exists billing_webhook_events_status_received_idx on public.billing_webhook_events (status, received_at);

alter table public.subscription_plans enable row level security;
alter table public.tenant_subscriptions enable row level security;
alter table public.billing_payments enable row level security;
alter table public.billing_webhook_events enable row level security;
revoke all on table public.subscription_plans from public, anon, authenticated;
revoke all on table public.tenant_subscriptions from public, anon, authenticated;
revoke all on table public.billing_payments from public, anon, authenticated;
revoke all on table public.billing_webhook_events from public, anon, authenticated;
grant all on table public.subscription_plans to service_role;
grant all on table public.tenant_subscriptions to service_role;
grant all on table public.billing_payments to service_role;
grant all on table public.billing_webhook_events to service_role;
grant usage, select on sequence public.billing_webhook_events_id_seq to service_role;
commit;
