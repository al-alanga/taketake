-- B6: tenant-scoped analytics, aggregated server-side.
begin;

-- Analytics reads every status by tenant and date; existing tenant/status/date index
-- cannot efficiently serve this predicate because status is not constrained.
create index if not exists orders_tenant_created_at_analytics_idx
  on public.orders (tenant_id, created_at desc);

-- Loyalty analytics aggregates the ledger by tenant and period, not by customer.
create index if not exists loyalty_ledger_tenant_created_at_analytics_idx
  on public.loyalty_points_ledger (tenant_id, created_at desc);

-- Cover composite foreign keys used by tenant-scoped customer and promotion relations.
create index if not exists orders_tenant_customer_idx
  on public.orders (tenant_id, customer_id);

create index if not exists orders_tenant_promotion_idx
  on public.orders (tenant_id, promotion_id);

-- Cover the promotions creator foreign key flagged by the database advisor.
create index if not exists promotions_created_by_idx
  on public.promotions (created_by);

create or replace function public.get_tenant_analytics(
  p_tenant_id uuid,
  p_from date,
  p_to date
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_start timestamptz;
  v_end timestamptz;
  v_previous_start timestamptz;
  v_previous_end timestamptz;
  v_days integer;
  v_summary jsonb;
  v_previous jsonb;
  v_daily jsonb;
  v_products jsonb;
  v_promotions jsonb;
  v_loyalty jsonb;
begin
  if auth.uid() is null or p_tenant_id is null or p_from is null or p_to is null
     or p_to < p_from or (p_to - p_from) > 365 then
    raise exception 'invalid_analytics_period' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.memberships m
    where m.tenant_id = p_tenant_id
      and m.user_id = auth.uid()
      and m.role in ('owner'::public.member_role, 'manager'::public.member_role)
  ) then
    raise exception 'analytics_forbidden' using errcode = '42501';
  end if;

  v_start := p_from::timestamp at time zone 'Africa/Maputo';
  v_end := (p_to + 1)::timestamp at time zone 'Africa/Maputo';
  v_days := (p_to - p_from) + 1;
  v_previous_end := v_start;
  v_previous_start := (p_from::timestamp - make_interval(days => v_days)) at time zone 'Africa/Maputo';

  select jsonb_build_object(
    'orders', count(*),
    'completed_orders', count(*) filter (where o.status = 'completed'),
    'cancelled_orders', count(*) filter (where o.status = 'cancelled'),
    'gross_minor', coalesce(sum(o.subtotal_minor + o.delivery_fee_minor) filter (where o.status = 'completed'), 0),
    'discount_minor', coalesce(sum(o.discount_minor) filter (where o.status = 'completed'), 0),
    'net_minor', coalesce(sum(o.total_minor) filter (where o.status = 'completed'), 0),
    'average_ticket_minor', coalesce(round(avg(o.total_minor) filter (where o.status = 'completed')), 0)
  ) into v_summary
  from public.orders o
  where o.tenant_id = p_tenant_id and o.created_at >= v_start and o.created_at < v_end;

  select jsonb_build_object(
    'orders', count(*),
    'completed_orders', count(*) filter (where o.status = 'completed'),
    'cancelled_orders', count(*) filter (where o.status = 'cancelled'),
    'gross_minor', coalesce(sum(o.subtotal_minor + o.delivery_fee_minor) filter (where o.status = 'completed'), 0),
    'discount_minor', coalesce(sum(o.discount_minor) filter (where o.status = 'completed'), 0),
    'net_minor', coalesce(sum(o.total_minor) filter (where o.status = 'completed'), 0),
    'average_ticket_minor', coalesce(round(avg(o.total_minor) filter (where o.status = 'completed')), 0)
  ) into v_previous
  from public.orders o
  where o.tenant_id = p_tenant_id and o.created_at >= v_previous_start and o.created_at < v_previous_end;

  select coalesce(jsonb_agg(day_row order by day_row->>'date'), '[]'::jsonb) into v_daily
  from (
    select jsonb_build_object(
      'date', d.day::date,
      'orders', count(o.id),
      'completed_orders', count(o.id) filter (where o.status = 'completed'),
      'cancelled_orders', count(o.id) filter (where o.status = 'cancelled'),
      'net_minor', coalesce(sum(o.total_minor) filter (where o.status = 'completed'), 0)
    ) as day_row
    from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') d(day)
    left join public.orders o
      on o.tenant_id = p_tenant_id
     and o.created_at >= (d.day at time zone 'Africa/Maputo')
     and o.created_at < ((d.day + interval '1 day') at time zone 'Africa/Maputo')
    group by d.day
  ) daily_rows;

  select coalesce(jsonb_agg(product_row order by (product_row->>'quantity')::bigint desc), '[]'::jsonb) into v_products
  from (
    select jsonb_build_object(
      'name', oi.product_name_snapshot,
      'quantity', sum(oi.quantity),
      'revenue_minor', sum(oi.line_total_minor)
    ) as product_row
    from public.order_items oi
    join public.orders o on o.id = oi.order_id and o.tenant_id = oi.tenant_id
    where oi.tenant_id = p_tenant_id
      and o.status = 'completed'
      and o.created_at >= v_start and o.created_at < v_end
    group by oi.product_name_snapshot
    order by sum(oi.quantity) desc, sum(oi.line_total_minor) desc
    limit 10
  ) product_rows;

  select coalesce(jsonb_build_object(
    'redemptions', count(pr.id),
    'discount_minor', coalesce(sum(pr.discount_minor), 0),
    'distinct_promotions', count(distinct pr.promotion_id)
  ), jsonb_build_object('redemptions', 0, 'discount_minor', 0, 'distinct_promotions', 0))
  into v_promotions
  from public.promotion_redemptions pr
  join public.orders o on o.id = pr.order_id and o.tenant_id = pr.tenant_id
  where pr.tenant_id = p_tenant_id
    and o.status = 'completed'
    and o.created_at >= v_start and o.created_at < v_end;

  select jsonb_build_object(
    'points_earned', coalesce(sum(l.points_delta) filter (where l.entry_type = 'earn'), 0),
    'points_reversed', coalesce(-sum(l.points_delta) filter (where l.entry_type = 'reversal'), 0),
    'net_points', coalesce(sum(l.points_delta), 0)
  ) into v_loyalty
  from public.loyalty_points_ledger l
  where l.tenant_id = p_tenant_id and l.created_at >= v_start and l.created_at < v_end;

  return jsonb_build_object(
    'from', p_from,
    'to', p_to,
    'summary', v_summary,
    'previous_period', v_previous,
    'daily', v_daily,
    'top_products', v_products,
    'promotions', v_promotions,
    'loyalty', v_loyalty
  );
end;
$$;

revoke all on function public.get_tenant_analytics(uuid, date, date) from public, anon;
grant execute on function public.get_tenant_analytics(uuid, date, date) to authenticated, service_role;

commit;
