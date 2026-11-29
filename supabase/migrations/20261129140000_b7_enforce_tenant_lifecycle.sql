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

commit;
