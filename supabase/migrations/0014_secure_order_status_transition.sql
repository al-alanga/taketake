-- Enforce order status transitions inside a trusted database boundary.
-- Direct UPDATE privileges are removed; authenticated users call this narrow RPC.
create or replace function public.transition_order_status(
  p_order_id uuid,
  p_tenant_id uuid,
  p_next_status public.order_status
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.member_role;
  v_current_status public.order_status;
begin
  if auth.uid() is null then
    return 'forbidden';
  end if;

  select m.role into v_role
  from public.memberships m
  where m.user_id = auth.uid()
    and m.tenant_id = p_tenant_id
  limit 1;

  if v_role is null then
    return 'forbidden';
  end if;

  select o.status into v_current_status
  from public.orders o
  where o.id = p_order_id
    and o.tenant_id = p_tenant_id
  for update;

  if v_current_status is null then
    return 'not_found';
  end if;

  if not (
    (v_current_status = 'received' and p_next_status in ('accepted', 'cancelled')) or
    (v_current_status = 'accepted' and p_next_status in ('preparing', 'cancelled')) or
    (v_current_status = 'preparing' and p_next_status in ('ready', 'cancelled')) or
    (v_current_status = 'ready' and p_next_status in ('completed', 'cancelled'))
  ) then
    return 'invalid_transition';
  end if;

  if v_role = 'kitchen' and p_next_status not in ('preparing', 'ready') then
    return 'forbidden';
  end if;

  if v_role not in ('owner', 'manager', 'staff', 'kitchen') then
    return 'forbidden';
  end if;

  update public.orders
  set status = p_next_status, updated_at = pg_catalog.now()
  where id = p_order_id
    and tenant_id = p_tenant_id
    and status = v_current_status;

  if not found then
    return 'conflict';
  end if;

  return 'updated';
end;
$$;

revoke all on function public.transition_order_status(uuid, uuid, public.order_status)
  from public, anon;
grant execute on function public.transition_order_status(uuid, uuid, public.order_status)
  to authenticated;
