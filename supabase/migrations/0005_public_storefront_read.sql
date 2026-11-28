-- Public storefronts may read only visible tenant identity, active categories and published products.
-- No public write policy is added. Checkout/order creation remains a separate, validated milestone.
grant select on public.tenants, public.categories, public.products to anon, authenticated;

drop policy if exists tenants_public_storefront_select on public.tenants;
create policy tenants_public_storefront_select
  on public.tenants for select to anon, authenticated
  using (status in ('trial', 'active'));

drop policy if exists categories_public_storefront_select on public.categories;
create policy categories_public_storefront_select
  on public.categories for select to anon, authenticated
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
  on public.products for select to anon, authenticated
  using (
    status = 'published'
    and exists (
      select 1 from public.tenants t
      where t.id = products.tenant_id
        and t.status in ('trial', 'active')
    )
  );
