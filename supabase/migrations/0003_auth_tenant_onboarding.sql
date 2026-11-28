-- Provision the first tenant and its owner membership atomically.
-- The tenant is always created for auth.uid(); clients cannot choose an owner ID.
create or replace function public.create_tenant_for_current_user(tenant_name text, tenant_slug text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  new_tenant_id uuid;
begin
  if current_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if tenant_name is null or char_length(trim(tenant_name)) not between 2 and 120 then
    raise exception 'Invalid tenant name' using errcode = '22023';
  end if;

  if tenant_slug is null or char_length(tenant_slug) not between 2 and 63
     or tenant_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then
    raise exception 'Invalid tenant slug' using errcode = '22023';
  end if;

  -- A user may own/create one initial tenant in this onboarding flow.
  if exists (select 1 from public.memberships where user_id = current_user_id) then
    raise exception 'User already belongs to a tenant' using errcode = '23505';
  end if;

  insert into public.tenants (name, slug)
  values (trim(tenant_name), tenant_slug)
  returning id into new_tenant_id;

  insert into public.memberships (tenant_id, user_id, role)
  values (new_tenant_id, current_user_id, 'owner');

  insert into public.audit_logs (tenant_id, actor_user_id, action, entity_type, entity_id, metadata)
  values (new_tenant_id, current_user_id, 'tenant.created', 'tenant', new_tenant_id::text, jsonb_build_object('source', 'self_service_onboarding'));

  return new_tenant_id;
end;
$$;

revoke all on function public.create_tenant_for_current_user(text, text) from public;
grant execute on function public.create_tenant_for_current_user(text, text) to authenticated;
