-- M6 closure: allow a tightly controlled post-completion cancellation so
-- loyalty reversals can execute, while preserving the normal order state machine.
-- Only tenant owners/managers may perform this financial correction; every such
-- correction is recorded in audit_logs in the same transaction.
begin;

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
begin
  if auth.uid() is null or p_order_id is null or p_tenant_id is null then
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

  -- Post-completion cancellation is a financial correction, not an ordinary
  -- workflow action. Keep it restricted to tenant owners/managers.
  if v_current_status = 'completed'::public.order_status
     and v_next_status = 'cancelled'::public.order_status then
    if v_role not in ('owner'::public.member_role, 'manager'::public.member_role) then
      return false;
    end if;
  elsif not (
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
  if v_rows <> 1 then
    return false;
  end if;

  if v_current_status = 'completed'::public.order_status
     and v_next_status = 'cancelled'::public.order_status then
    insert into public.audit_logs (
      tenant_id, actor_user_id, action, entity_type, entity_id, metadata
    ) values (
      p_tenant_id, auth.uid(), 'order.completed_cancellation',
      'order', p_order_id::text,
      jsonb_build_object(
        'previous_status', v_current_status::text,
        'next_status', v_next_status::text,
        'reason', 'post_completion_financial_correction',
        'loyalty_reversal_triggered', true
      )
    );
  end if;

  return true;
end;
$$;

revoke all on function public.transition_order_status(uuid, uuid, text) from public, anon;
grant execute on function public.transition_order_status(uuid, uuid, text) to authenticated;

commit;
