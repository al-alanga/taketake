-- M4 security fix: storefront reads are public only for anonymous visitors.
-- Authenticated users must use tenant-membership policies, not the public
-- storefront policies, otherwise permissive RLS policies can expose other
-- tenants' published products/categories.
drop policy if exists tenants_public_storefront_select on public.tenants;
create policy tenants_public_storefront_select
  on public.tenants for select to anon
  using (status in ('trial', 'active'));

drop policy if exists categories_public_storefront_select on public.categories;
create policy categories_public_storefront_select
  on public.categories for select to anon
  using (
    is_active
    and exists (
      select 1 from public.tenants t
      where t.id = categories.tenant_id
        and t.status in ('trial', 'active')
    )
  );

drop policy if exists products_public_storefront_select on public.products;
create policy products_public_storefront_select
  on public.products for select to anon
  using (
    status = 'published'
    and exists (
      select 1 from public.tenants t
      where t.id = products.tenant_id
        and t.status in ('trial', 'active')
    )
  );
