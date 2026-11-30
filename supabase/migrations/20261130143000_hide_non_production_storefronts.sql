-- Keep internal/test tenants out of public storefront reads, even while their lifecycle status is trial.
-- This migration changes repository policy only; it must be applied through the normal migration workflow.
drop policy if exists tenants_public_storefront_select on public.tenants;
create policy tenants_public_storefront_select
  on public.tenants for select to anon, authenticated
  using (
    status in ('trial', 'active')
    and (brand->>'non_production') is distinct from 'true'
  );

drop policy if exists categories_public_storefront_select on public.categories;
create policy categories_public_storefront_select
  on public.categories for select to anon, authenticated
  using (
    is_active
    and exists (
      select 1 from public.tenants t
      where t.id = categories.tenant_id
        and t.status in ('trial', 'active')
        and (t.brand->>'non_production') is distinct from 'true'
    )
  );

drop policy if exists products_public_storefront_select on public.products;
create policy products_public_storefront_select
  on public.products for select to anon, authenticated
  using (
    status = 'published'
    and exists (
      select 1 from public.tenants t
      where t.id = products.tenant_id
        and t.status in ('trial', 'active')
        and (t.brand->>'non_production') is distinct from 'true'
    )
  );
