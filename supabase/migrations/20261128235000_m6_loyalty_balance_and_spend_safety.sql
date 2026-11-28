-- M6 closure hardening: never let a loyalty reversal drive a customer's
-- balance negative, and do not rewrite lifetime spend when no money was refunded.
begin;

create or replace function public.apply_order_loyalty_transition()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_points integer;
  v_earned_points integer;
  v_available_points bigint;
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
      -- The order no longer counts as completed, but lifetime spend is a
      -- monetary aggregate: retain it unless a separate refund is recorded.
      update public.customers
      set completed_orders_count = greatest(0, completed_orders_count - 1),
          updated_at = pg_catalog.now()
      where tenant_id = new.tenant_id and id = v_customer_id;

      -- Lock the aggregate row before computing the reversible balance.
      select c.loyalty_points_balance into v_available_points
      from public.customers c
      where c.tenant_id = new.tenant_id and c.id = v_customer_id
      for update;
    else
      select c.loyalty_points_balance into v_available_points
      from public.customers c
      where c.tenant_id = new.tenant_id and c.id = v_customer_id
      for update;
    end if;

    -- Reverse only points still available. Already-spent points are not
    -- clawed back into a negative balance; the ledger note records partial
    -- reversal where applicable. A zero balance creates no zero-delta row.
    select l.points_delta into v_earned_points
    from public.loyalty_points_ledger l
    where l.tenant_id = new.tenant_id
      and l.order_id = new.id
      and l.entry_type = 'earn'
    limit 1;

    if v_earned_points is not null and v_earned_points > 0 then
      v_points := least(v_earned_points::bigint, greatest(coalesce(v_available_points, 0), 0))::integer;
      if v_points > 0 then
        insert into public.loyalty_points_ledger
          (tenant_id, customer_id, order_id, entry_type, points_delta, note)
        values
          (
            new.tenant_id,
            v_customer_id,
            new.id,
            'reversal',
            -v_points,
            case when v_points < v_earned_points
              then 'Reversão parcial: pontos disponíveis; pontos já utilizados preservados'
              else 'Reversão por cancelamento'
            end
          )
        on conflict (tenant_id, order_id, entry_type) do nothing;
      end if;
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.apply_order_loyalty_transition() from public, anon, authenticated;
commit;
