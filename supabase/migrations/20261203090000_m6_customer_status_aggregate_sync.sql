-- Keep customer purchase aggregates consistent when an existing order changes status.
-- This migration changes trigger behaviour only; it does not rewrite existing customer data.
begin;

create or replace function public.sync_customer_aggregates_on_order_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is not distinct from old.status
     or new.customer_id is null
     or new.tenant_id is distinct from old.tenant_id
     or new.customer_id is distinct from old.customer_id then
    return new;
  end if;

  if old.status is distinct from 'completed' and new.status = 'completed' then
    update public.customers
    set completed_orders_count = completed_orders_count + 1,
        lifetime_spend_minor = lifetime_spend_minor + greatest(new.total_minor, 0),
        updated_at = pg_catalog.now()
    where tenant_id = new.tenant_id and id = new.customer_id;
  elsif old.status = 'completed' and new.status is distinct from 'completed' then
    update public.customers
    set completed_orders_count = greatest(completed_orders_count - 1, 0),
        lifetime_spend_minor = greatest(lifetime_spend_minor - greatest(old.total_minor, 0), 0),
        updated_at = pg_catalog.now()
    where tenant_id = new.tenant_id and id = new.customer_id;
  end if;

  return new;
end;
$$;

revoke all on function public.sync_customer_aggregates_on_order_status() from public, anon, authenticated;

drop trigger if exists orders_sync_customer_aggregates_on_status on public.orders;
create trigger orders_sync_customer_aggregates_on_status
after update of status on public.orders
for each row execute function public.sync_customer_aggregates_on_order_status();

commit;
