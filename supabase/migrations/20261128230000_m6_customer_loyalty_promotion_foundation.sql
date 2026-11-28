-- M6 foundation: tenant-scoped customer profiles, loyalty ledger and promotions.
-- Public checkout remains server-mediated; clients cannot write loyalty or redemption rows directly.
begin;

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  phone_normalized text not null check (length(phone_normalized) between 7 and 40),
  display_name text not null check (length(trim(display_name)) between 2 and 120),
  orders_count integer not null default 0 check (orders_count >= 0),
  completed_orders_count integer not null default 0 check (completed_orders_count >= 0),
  lifetime_spend_minor bigint not null default 0 check (lifetime_spend_minor >= 0),
  loyalty_points_balance bigint not null default 0 check (loyalty_points_balance >= 0),
  first_order_at timestamptz not null default now(),
  last_order_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  unique (tenant_id, phone_normalized)
);

create index if not exists customers_tenant_last_order_idx
  on public.customers (tenant_id, last_order_at desc);
create index if not exists customers_tenant_spend_idx
  on public.customers (tenant_id, lifetime_spend_minor desc);

create table if not exists public.promotions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  code text not null check (code ~ '^[A-Z0-9][A-Z0-9_-]{2,39}$'),
  name text not null check (length(trim(name)) between 2 and 120),
  description text not null default '',
  discount_type text not null check (discount_type in ('percentage', 'fixed')),
  discount_value integer not null check (discount_value > 0),
  minimum_subtotal_minor integer not null default 0 check (minimum_subtotal_minor >= 0),
  maximum_discount_minor integer check (maximum_discount_minor is null or maximum_discount_minor > 0),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  usage_limit integer check (usage_limit is null or usage_limit > 0),
  usage_count integer not null default 0 check (usage_count >= 0),
  per_customer_limit integer not null default 1 check (per_customer_limit between 1 and 100),
  is_active boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  unique (tenant_id, code),
  check (discount_type <> 'percentage' or discount_value between 1 and 100),
  check (ends_at is null or ends_at > starts_at),
  check (maximum_discount_minor is null or discount_type = 'percentage')
);

create index if not exists promotions_tenant_active_window_idx
  on public.promotions (tenant_id, is_active, starts_at, ends_at);

alter table public.orders
  add column if not exists customer_id uuid,
  add column if not exists discount_minor integer not null default 0 check (discount_minor >= 0),
  add column if not exists promotion_id uuid;

alter table public.orders drop constraint if exists orders_total_minor_check;
alter table public.orders add constraint orders_total_minor_check
  check (total_minor = subtotal_minor + delivery_fee_minor - discount_minor);
alter table public.orders drop constraint if exists orders_discount_not_above_subtotal_check;
alter table public.orders add constraint orders_discount_not_above_subtotal_check
  check (discount_minor <= subtotal_minor);

alter table public.orders drop constraint if exists orders_customer_tenant_fk;
alter table public.orders add constraint orders_customer_tenant_fk
  foreign key (tenant_id, customer_id) references public.customers(tenant_id, id) on delete set null (customer_id);
alter table public.orders drop constraint if exists orders_promotion_tenant_fk;
alter table public.orders add constraint orders_promotion_tenant_fk
  foreign key (tenant_id, promotion_id) references public.promotions(tenant_id, id) on delete set null (promotion_id);

create table if not exists public.promotion_redemptions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  promotion_id uuid not null,
  order_id uuid not null,
  customer_id uuid,
  discount_minor integer not null check (discount_minor > 0),
  redeemed_at timestamptz not null default now(),
  unique (tenant_id, id),
  unique (tenant_id, order_id),
  foreign key (tenant_id, promotion_id) references public.promotions(tenant_id, id) on delete restrict,
  foreign key (tenant_id, order_id) references public.orders(tenant_id, id) on delete cascade,
  foreign key (tenant_id, customer_id) references public.customers(tenant_id, id) on delete set null (customer_id)
);

create index if not exists promotion_redemptions_tenant_promotion_idx
  on public.promotion_redemptions (tenant_id, promotion_id, redeemed_at desc);
create index if not exists promotion_redemptions_customer_idx
  on public.promotion_redemptions (tenant_id, customer_id, redeemed_at desc);

create table if not exists public.loyalty_points_ledger (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  customer_id uuid not null,
  order_id uuid not null,
  entry_type text not null check (entry_type in ('earn', 'reversal', 'adjustment')),
  points_delta integer not null check (points_delta <> 0),
  note text not null default '',
  created_at timestamptz not null default now(),
  unique (tenant_id, id),
  unique (tenant_id, order_id, entry_type),
  foreign key (tenant_id, customer_id) references public.customers(tenant_id, id) on delete cascade,
  foreign key (tenant_id, order_id) references public.orders(tenant_id, id) on delete cascade,
  check ((entry_type = 'earn' and points_delta > 0) or (entry_type = 'reversal' and points_delta < 0) or entry_type = 'adjustment')
);

create index if not exists loyalty_ledger_customer_history_idx
  on public.loyalty_points_ledger (tenant_id, customer_id, created_at desc);

alter table public.customers enable row level security;
alter table public.promotions enable row level security;
alter table public.promotion_redemptions enable row level security;
alter table public.loyalty_points_ledger enable row level security;

drop policy if exists customers_select_member on public.customers;
create policy customers_select_member on public.customers
  for select to authenticated using (public.is_tenant_member(tenant_id));

drop policy if exists promotions_select_member on public.promotions;
create policy promotions_select_member on public.promotions
  for select to authenticated using (public.is_tenant_member(tenant_id));
drop policy if exists promotions_manage_admin on public.promotions;
create policy promotions_manage_admin on public.promotions
  for all to authenticated
  using (public.has_tenant_role(tenant_id, array['owner','manager']::public.member_role[]))
  with check (public.has_tenant_role(tenant_id, array['owner','manager']::public.member_role[]));

drop policy if exists promotion_redemptions_select_admin on public.promotion_redemptions;
create policy promotion_redemptions_select_admin on public.promotion_redemptions
  for select to authenticated
  using (public.has_tenant_role(tenant_id, array['owner','manager']::public.member_role[]));

drop policy if exists loyalty_ledger_select_member on public.loyalty_points_ledger;
create policy loyalty_ledger_select_member on public.loyalty_points_ledger
  for select to authenticated using (public.is_tenant_member(tenant_id));

-- Keep aggregate customer data and points balance server-maintained.
revoke insert, update, delete on public.customers from public, anon, authenticated;
revoke insert, update, delete on public.promotion_redemptions from public, anon, authenticated;
revoke insert, update, delete on public.loyalty_points_ledger from public, anon, authenticated;

create or replace function public.normalize_customer_phone(p_phone text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(coalesce(p_phone, ''), '[^0-9+]', '', 'g');
$$;

revoke all on function public.normalize_customer_phone(text) from public, anon;
grant execute on function public.normalize_customer_phone(text) to authenticated, service_role;

create or replace function public.sync_customer_profile_from_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_customer_id uuid;
  v_phone text;
begin
  v_phone := public.normalize_customer_phone(new.customer_phone);
  if length(v_phone) < 7 then
    return new;
  end if;

  insert into public.customers (
    tenant_id, phone_normalized, display_name, orders_count,
    completed_orders_count, lifetime_spend_minor, first_order_at, last_order_at
  ) values (
    new.tenant_id, v_phone, trim(new.customer_name),
    1, case when new.status = 'completed' then 1 else 0 end,
    case when new.status = 'completed' then new.total_minor else 0 end,
    new.created_at, new.created_at
  )
  on conflict (tenant_id, phone_normalized) do update set
    display_name = excluded.display_name,
    orders_count = public.customers.orders_count + 1,
    completed_orders_count = public.customers.completed_orders_count + excluded.completed_orders_count,
    lifetime_spend_minor = public.customers.lifetime_spend_minor + excluded.lifetime_spend_minor,
    last_order_at = greatest(public.customers.last_order_at, excluded.last_order_at),
    updated_at = pg_catalog.now()
  returning id into v_customer_id;

  update public.orders set customer_id = v_customer_id
  where id = new.id and tenant_id = new.tenant_id and customer_id is distinct from v_customer_id;

  return new;
end;
$$;

revoke all on function public.sync_customer_profile_from_order() from public, anon, authenticated;

drop trigger if exists orders_sync_customer_profile on public.orders;
create trigger orders_sync_customer_profile
after insert on public.orders
for each row execute function public.sync_customer_profile_from_order();

create or replace function public.apply_order_loyalty_transition()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_points integer;
  v_customer_id uuid;
begin
  if new.status is not distinct from old.status then
    return new;
  end if;

  if new.status = 'completed' then
    select o.customer_id into v_customer_id
    from public.orders o where o.id = new.id and o.tenant_id = new.tenant_id;
    if v_customer_id is not null then
      v_points := floor(greatest(new.total_minor, 0)::numeric / 10000)::integer;
      if v_points > 0 then
        insert into public.loyalty_points_ledger (tenant_id, customer_id, order_id, entry_type, points_delta, note)
        values (new.tenant_id, v_customer_id, new.id, 'earn', v_points, 'Pontos por encomenda concluída')
        on conflict (tenant_id, order_id, entry_type) do nothing;
      end if;
    end if;
  elsif new.status = 'cancelled' then
    insert into public.loyalty_points_ledger (tenant_id, customer_id, order_id, entry_type, points_delta, note)
    select l.tenant_id, l.customer_id, l.order_id, 'reversal', -l.points_delta, 'Reversão por cancelamento'
    from public.loyalty_points_ledger l
    where l.tenant_id = new.tenant_id and l.order_id = new.id and l.entry_type = 'earn'
    on conflict (tenant_id, order_id, entry_type) do nothing;
  end if;

  return new;
end;
$$;

revoke all on function public.apply_order_loyalty_transition() from public, anon, authenticated;

create or replace function public.apply_loyalty_ledger_balance()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.customers
  set loyalty_points_balance = loyalty_points_balance + new.points_delta,
      updated_at = pg_catalog.now()
  where tenant_id = new.tenant_id and id = new.customer_id;
  return new;
end;
$$;

revoke all on function public.apply_loyalty_ledger_balance() from public, anon, authenticated;

drop trigger if exists orders_apply_loyalty_transition on public.orders;
create trigger orders_apply_loyalty_transition
after update of status on public.orders
for each row execute function public.apply_order_loyalty_transition();

drop trigger if exists loyalty_ledger_update_balance on public.loyalty_points_ledger;
create trigger loyalty_ledger_update_balance
after insert on public.loyalty_points_ledger
for each row execute function public.apply_loyalty_ledger_balance();

commit;
