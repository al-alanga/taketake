-- B7: audited platform-level tenant lifecycle management.
begin;

create index if not exists tenants_status_created_at_admin_idx
  on public.tenants (status, created_at desc);

create or replace function public.admin_set_tenant_status(
  p_tenant_id uuid,
  p_status public.tenant_status
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_old_status public.tenant_status;
  v_name text;
begin
  if v_actor is null then
    raise exception 'authentication_required' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.platform_admins pa where pa.user_id = v_actor
  ) then
    raise exception 'platform_admin_required' using errcode = '42501';
  end if;

  if p_tenant_id is null or p_status is null then
    raise exception 'invalid_tenant_status' using errcode = '22023';
  end if;

  select t.status, t.name into v_old_status, v_name
  from public.tenants t
  where t.id = p_tenant_id
  for update;

  if not found then
    raise exception 'tenant_not_found' using errcode = 'P0002';
  end if;

  if v_old_status = p_status then
    return jsonb_build_object(
      'tenant_id', p_tenant_id,
      'status', p_status,
      'changed', false
    );
  end if;

  update public.tenants
  set status = p_status, updated_at = now()
  where id = p_tenant_id;

  insert into public.audit_logs (
    tenant_id, actor_user_id, action, entity_type, entity_id, metadata
  ) values (
    p_tenant_id,
    v_actor,
    'platform.tenant_status_changed',
    'tenant',
    p_tenant_id::text,
    jsonb_build_object(
      'tenant_name', v_name,
      'previous_status', v_old_status,
      'new_status', p_status
    )
  );

  return jsonb_build_object(
    'tenant_id', p_tenant_id,
    'status', p_status,
    'previous_status', v_old_status,
    'changed', true
  );
end;
$$;

revoke all on function public.admin_set_tenant_status(uuid, public.tenant_status) from public, anon;
grant execute on function public.admin_set_tenant_status(uuid, public.tenant_status) to authenticated;

commit;
