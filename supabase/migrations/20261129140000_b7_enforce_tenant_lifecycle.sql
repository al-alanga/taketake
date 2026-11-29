-- B7: prevent suspended/closed tenants from performing tenant-role operations.
begin;

create or replace function public.has_tenant_role(
  target_tenant uuid,
  allowed_roles public.member_role[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    join public.tenants t on t.id = m.tenant_id
    where m.tenant_id = target_tenant
      and m.user_id = (select auth.uid())
      and m.role = any(allowed_roles)
      and t.status in ('trial'::public.tenant_status, 'active'::public.tenant_status)
  );
$$;

revoke all on function public.has_tenant_role(uuid, public.member_role[]) from public, anon;
grant execute on function public.has_tenant_role(uuid, public.member_role[]) to authenticated;


-- The order state-machine RPC is SECURITY DEFINER and checks memberships itself;
-- explicitly enforce tenant lifecycle here as well (it cannot rely on RLS).
create or replace function public.transition_order_status(
  p_order_id uuid,
  p_tenant_id uuid,
  p_next_status text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_current_status public.order_status;
  v_role public.member_role;
  v_next_status public.order_status;
  v_rows integer;
  v_tenant_status public.tenant_status;
begin
  if auth.uid() is null or p_order_id is null or p_tenant_id is null then
    return false;
  end if;

  -- Serialize order transitions against platform status changes. The admin
  -- lifecycle RPC takes FOR UPDATE on the same tenant row; FOR SHARE here
  -- prevents a transition from slipping through concurrently with suspension.
  select t.status into v_tenant_status
  from public.tenants t
  where t.id = p_tenant_id
  for share;

  if not found or v_tenant_status not in (
    'trial'::public.tenant_status,
    'active'::public.tenant_status
  ) then
    return false;
  end if;

  begin
    v_next_status := p_next_status::public.order_status;
  exception when invalid_text_representation then
    return false;
  end;

  select m.role into v_role
  from public.memberships m
  where m.tenant_id = p_tenant_id
    and m.user_id = auth.uid()
  limit 1;

  if v_role is null then
    return false;
  end if;

  if v_role = 'kitchen'::public.member_role
     and v_next_status not in ('preparing'::public.order_status, 'ready'::public.order_status) then
    return false;
  end if;

  select o.status into v_current_status
  from public.orders o
  where o.id = p_order_id and o.tenant_id = p_tenant_id
  for update;

  if v_current_status is null then
    return false;
  end if;

  if not (
    (v_current_status = 'received'::public.order_status and v_next_status in ('accepted'::public.order_status, 'cancelled'::public.order_status))
    or (v_current_status = 'accepted'::public.order_status and v_next_status in ('preparing'::public.order_status, 'cancelled'::public.order_status))
    or (v_current_status = 'preparing'::public.order_status and v_next_status in ('ready'::public.order_status, 'cancelled'::public.order_status))
    or (v_current_status = 'ready'::public.order_status and v_next_status in ('completed'::public.order_status, 'cancelled'::public.order_status))
  ) then
    return false;
  end if;

  update public.orders
  set status = v_next_status, updated_at = pg_catalog.now()
  where id = p_order_id and tenant_id = p_tenant_id and status = v_current_status;

  get diagnostics v_rows = row_count;
  return v_rows = 1;
end;
$$;

revoke all on function public.transition_order_status(uuid, uuid, text) from public, anon;
grant execute on function public.transition_order_status(uuid, uuid, text) to authenticated;

commit;
