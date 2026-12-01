-- Enforce tenant lifecycle inside the database, not only in the application.
-- This migration is intentionally not applied to the active database by this commit.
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
  v_tenant_status text;
  v_rows integer;
begin
  if auth.uid() is null or p_order_id is null or p_tenant_id is null or p_next_status is null then
    return false;
  end if;

  -- Lock the lifecycle row so a concurrent suspension cannot race this transition.
  -- The lock is held until transaction end; lifecycle updates wait for this operation.
  select t.status::text into v_tenant_status
  from public.tenants t
  where t.id = p_tenant_id
  for share;

  if v_tenant_status is null or v_tenant_status not in ('trial', 'active') then
    return false;
  end if;

  begin
    v_next_status := p_next_status::public.order_status;
  exception when invalid_text_representation then
    return false;
  end;

  -- Hold the membership row while authorizing the transition so a
  -- concurrent membership revocation cannot race this privileged update.
  select m.role into v_role
  from public.memberships m
  where m.tenant_id = p_tenant_id
    and m.user_id = auth.uid()
  limit 1
  for share;

  -- Only operational tenant roles may transition orders. Keep this allowlist
  -- explicit so future enum roles do not inherit privileges automatically.
  if v_role is null or v_role not in (
    'owner'::public.member_role,
    'manager'::public.member_role,
    'staff'::public.member_role,
    'kitchen'::public.member_role
  ) then
    return false;
  end if;

  -- Kitchen accounts may only move orders into active kitchen states.
  if v_role = 'kitchen'::public.member_role
     and v_next_status not in ('preparing'::public.order_status, 'ready'::public.order_status) then
    return false;
  end if;

  -- Serialize concurrent attempts for the same order and tenant.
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
  where id = p_order_id
    and tenant_id = p_tenant_id
    and status = v_current_status;

  get diagnostics v_rows = row_count;
  return v_rows = 1;
end;
$$;

-- Avoid inheriting any accidental grants from older function definitions.
revoke all on function public.transition_order_status(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.transition_order_status(uuid, uuid, text) to authenticated;
