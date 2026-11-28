-- B0: administrative tenant provisioning. The target owner must already exist in Supabase Auth.
create or replace function public.admin_create_tenant(
  tenant_name text,
  tenant_slug text,
  owner_user_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_tenant_id uuid;
begin
  if auth.uid() is null or not public.is_platform_admin() then
    raise exception 'Platform administrator access required' using errcode = '42501';
  end if;
  if tenant_name is null or char_length(trim(tenant_name)) not between 2 and 120 then
    raise exception 'Invalid tenant name' using errcode = '22023';
  end if;
  if tenant_slug is null or char_length(tenant_slug) not between 2 and 63
     or tenant_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then
    raise exception 'Invalid tenant slug' using errcode = '22023';
  end if;
  if owner_user_id is null or not exists (select 1 from auth.users u where u.id = owner_user_id) then
    raise exception 'Owner must be an existing authenticated user' using errcode = '22023';
  end if;
  insert into public.tenants (name, slug)
  values (trim(tenant_name), tenant_slug)
  returning id into new_tenant_id;
  insert into public.memberships (tenant_id, user_id, role)
  values (new_tenant_id, owner_user_id, 'owner');
  insert into public.audit_logs (tenant_id, actor_user_id, action, entity_type, entity_id, metadata)
  values (new_tenant_id, auth.uid(), 'tenant.created', 'tenant', new_tenant_id::text,
    jsonb_build_object('source', 'platform_admin', 'owner_user_id', owner_user_id));
  return new_tenant_id;
end;
$$;
revoke all on function public.admin_create_tenant(text, text, uuid) from public;
grant execute on function public.admin_create_tenant(text, text, uuid) to authenticated;
