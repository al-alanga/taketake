create or replace function public.audit_order_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    insert into public.audit_logs (tenant_id, actor_user_id, action, entity_type, entity_id, metadata)
    values (
      new.tenant_id,
      auth.uid(),
      'order.status_changed',
      'order',
      new.id::text,
      jsonb_build_object('from', old.status::text, 'to', new.status::text, 'public_reference', new.public_reference)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists orders_audit_status_change on public.orders;
create trigger orders_audit_status_change
after update of status on public.orders
for each row execute function public.audit_order_status_change();
