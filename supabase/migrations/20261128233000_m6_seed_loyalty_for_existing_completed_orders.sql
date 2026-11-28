-- M6: award loyalty points for completed orders whose customer profile is
-- attached after INSERT by sync_customer_profile_from_order().
begin;

create or replace function public.ensure_completed_order_loyalty_earn()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_points integer;
begin
  if new.customer_id is null or new.status <> 'completed' then
    return new;
  end if;

  v_points := floor(greatest(new.total_minor, 0)::numeric / 10000)::integer;
  if v_points > 0 then
    insert into public.loyalty_points_ledger
      (tenant_id, customer_id, order_id, entry_type, points_delta, note)
    values
      (new.tenant_id, new.customer_id, new.id, 'earn', v_points, 'Pontos por encomenda concluída')
    on conflict (tenant_id, order_id, entry_type) do nothing;
  end if;

  return new;
end;
$$;

revoke all on function public.ensure_completed_order_loyalty_earn() from public, anon, authenticated;

drop trigger if exists orders_seed_completed_order_loyalty on public.orders;
create trigger orders_seed_completed_order_loyalty
after update of customer_id on public.orders
for each row
when (new.customer_id is not null and new.customer_id is distinct from old.customer_id and new.status = 'completed')
execute function public.ensure_completed_order_loyalty_earn();

commit;
