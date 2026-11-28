-- M6: keep customer lifetime metrics consistent when order status changes.
-- Initial order insertion is handled by sync_customer_profile_from_order().
-- This migration accounts for later transitions into and out of completed.
begin;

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

  select o.customer_id into v_customer_id
  from public.orders o
  where o.id = new.id and o.tenant_id = new.tenant_id;

  if new.status = 'completed' and old.status <> 'completed' then
    if v_customer_id is not null then
      update public.customers
      set completed_orders_count = completed_orders_count + 1,
          lifetime_spend_minor = lifetime_spend_minor + greatest(new.total_minor, 0),
          updated_at = pg_catalog.now()
      where tenant_id = new.tenant_id and id = v_customer_id;

      v_points := floor(greatest(new.total_minor, 0)::numeric / 10000)::integer;
      if v_points > 0 then
        insert into public.loyalty_points_ledger
          (tenant_id, customer_id, order_id, entry_type, points_delta, note)
        values
          (new.tenant_id, v_customer_id, new.id, 'earn', v_points, 'Pontos por encomenda concluída')
        on conflict (tenant_id, order_id, entry_type) do nothing;
      end if;
    end if;
  elsif new.status = 'cancelled' then
    if old.status = 'completed' and v_customer_id is not null then
      update public.customers
      set completed_orders_count = greatest(0, completed_orders_count - 1),
          lifetime_spend_minor = greatest(0, lifetime_spend_minor - greatest(old.total_minor, 0)),
          updated_at = pg_catalog.now()
      where tenant_id = new.tenant_id and id = v_customer_id;
    end if;

    insert into public.loyalty_points_ledger
      (tenant_id, customer_id, order_id, entry_type, points_delta, note)
    select l.tenant_id, l.customer_id, l.order_id, 'reversal', -l.points_delta, 'Reversão por cancelamento'
    from public.loyalty_points_ledger l
    where l.tenant_id = new.tenant_id and l.order_id = new.id and l.entry_type = 'earn'
    on conflict (tenant_id, order_id, entry_type) do nothing;
  end if;

  return new;
end;
$$;

revoke all on function public.apply_order_loyalty_transition() from public, anon, authenticated;

commit;
