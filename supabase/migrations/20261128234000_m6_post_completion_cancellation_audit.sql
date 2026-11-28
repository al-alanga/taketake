-- M6 closure: permit a tightly controlled post-completion cancellation so
-- loyalty reversals execute, and audit the exceptional transition in the
-- existing order-status audit event (avoid duplicate audit rows).
begin;

create or replace function public.transition_order_status(p_order_id uuid, p_tenant_id uuid, p_next_status text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  v_current_status public.order_status;
  v_role public.member_role;
  v_next_status public.order_status;
  v_rows integer;
begin
  if auth.uid() is null or p_order_id is null or p_tenant_id is null then return false; end if;
  begin
    v_next_status := p_next_status::public.order_status;
  exception when invalid_text_representation then return false;
  end;

  select m.role into v_role from public.memberships m
  where m.tenant_id = p_tenant_id and m.user_id = auth.uid() limit 1;
  if v_role is null then return false; end if;

  if v_role = 'kitchen'::public.member_role
     and v_next_status not in ('preparing'::public.order_status, 'ready'::public.order_status) then
    return false;
  end if;

  select o.status into v_current_status from public.orders o
  where o.id = p_order_id and o.tenant_id = p_tenant_id for update;
  if v_current_status is null then return false; end if;

  -- Operational/loyalty correction only; this does not issue a monetary refund.
  if v_current_status = 'completed'::public.order_status and v_next_status = 'cancelled'::public.order_status then
    if v_role not in ('owner'::public.member_role, 'manager'::public.member_role) then return false; end if;
  elsif not (
    (v_current_status = 'received'::public.order_status and v_next_status in ('accepted'::public.order_status, 'cancelled'::public.order_status))
    or (v_current_status = 'accepted'::public.order_status and v_next_status in ('preparing'::public.order_status, 'cancelled'::public.order_status))
    or (v_current_status = 'preparing'::public.order_status and v_next_status in ('ready'::public.order_status, 'cancelled'::public.order_status))
    or (v_current_status = 'ready'::public.order_status and v_next_status in ('completed'::public.order_status, 'cancelled'::public.order_status))
  ) then return false;
  end if;

  update public.orders set status = v_next_status, updated_at = pg_catalog.now()
  where id = p_order_id and tenant_id = p_tenant_id and status = v_current_status;
  get diagnostics v_rows = row_count;
  return v_rows = 1;
end;
$$;

-- Enrich the existing status-change audit event instead of creating a duplicate.
create or replace function public.audit_order_status_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    insert into public.audit_logs (tenant_id, actor_user_id, action, entity_type, entity_id, metadata)
    values (
      new.tenant_id, auth.uid(), 'order.status_changed', 'order', new.id::text,
      jsonb_build_object(
        'from', old.status::text,
        'to', new.status::text,
        'public_reference', new.public_reference,
        'post_completion_correction', old.status = 'completed'::public.order_status and new.status = 'cancelled'::public.order_status,
        'loyalty_reversal_expected', old.status = 'completed'::public.order_status and new.status = 'cancelled'::public.order_status,
        'monetary_refund_issued', false
      )
    );
  end if;
  return new;
end;
$$;

revoke all on function public.transition_order_status(uuid, uuid, text) from public, anon;
grant execute on function public.transition_order_status(uuid, uuid, text) to authenticated;
revoke all on function public.audit_order_status_change() from public, anon, authenticated;
commit;
