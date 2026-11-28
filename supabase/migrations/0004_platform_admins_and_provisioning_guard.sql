-- B0 security correction: separate platform administrators from restaurant memberships.
create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);

alter table public.platform_admins enable row level security;
revoke all on public.platform_admins from anon, authenticated;
grant select on public.platform_admins to authenticated;
drop policy if exists platform_admins_read_self on public.platform_admins;
create policy platform_admins_read_self on public.platform_admins
  for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.platform_admins pa
    where pa.user_id = (select auth.uid())
  );
$$;
revoke all on function public.is_platform_admin() from public;
grant execute on function public.is_platform_admin() to authenticated;

-- The earlier onboarding RPC is retained for migration history, but now requires
-- an explicitly provisioned platform administrator. New tenants must be created
-- through an authorised admin workflow, not public self-service.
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
  if current_user_id is null or not public.is_platform_admin() then
    raise exception 'Platform administrator access required' using errcode = '42501';
  end if;
  if tenant_name is null or char_length(trim(tenant_name)) not between 2 and 120 then
    raise exception 'Invalid tenant name' using errcode = '22023';
  end if;
  if tenant_slug is null or char_length(tenant_slug) not between 2 and 63
     or tenant_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then
    raise exception 'Invalid tenant slug' using errcode = '22023';
  end if;
  insert into public.tenants (name, slug)
  values (trim(tenant_name), tenant_slug)
  returning id into new_tenant_id;
  insert into public.memberships (tenant_id, user_id, role)
  values (new_tenant_id, current_user_id, 'owner');
  insert into public.audit_logs (tenant_id, actor_user_id, action, entity_type, entity_id, metadata)
  values (new_tenant_id, current_user_id, 'tenant.created', 'tenant', new_tenant_id::text,
    jsonb_build_object('source', 'platform_admin'));
  return new_tenant_id;
end;
$$;
revoke all on function public.create_tenant_for_current_user(text, text) from public;
grant execute on function public.create_tenant_for_current_user(text, text) to authenticated;
