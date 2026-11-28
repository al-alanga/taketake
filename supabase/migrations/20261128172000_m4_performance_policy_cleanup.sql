-- M4 follow-up: index foreign keys and avoid overlapping authenticated SELECT policies.
-- Keep the existing tenant membership checks and manager/owner write boundaries intact.

create index if not exists audit_logs_actor_user_id_idx on public.audit_logs (actor_user_id);
create index if not exists audit_logs_tenant_id_idx on public.audit_logs (tenant_id);
create index if not exists order_items_order_id_idx on public.order_items (order_id);
create index if not exists order_items_order_tenant_idx on public.order_items (tenant_id, order_id);
create index if not exists order_items_product_tenant_idx on public.order_items (tenant_id, product_id);
create index if not exists order_items_tenant_id_idx on public.order_items (tenant_id);
create index if not exists orders_location_tenant_idx on public.orders (tenant_id, location_id);
create index if not exists platform_admins_created_by_idx on public.platform_admins (created_by);
create index if not exists products_category_tenant_idx on public.products (tenant_id, category_id);

-- Split ALL policies so SELECT is governed only by the tenant-member SELECT policy.
drop policy if exists categories_manage_admin on public.categories;
create policy categories_insert_admin on public.categories for insert to authenticated
  with check (public.has_tenant_role(tenant_id, array['owner'::public.member_role, 'manager'::public.member_role]));
create policy categories_update_admin on public.categories for update to authenticated
  using (public.has_tenant_role(tenant_id, array['owner'::public.member_role, 'manager'::public.member_role]))
  with check (public.has_tenant_role(tenant_id, array['owner'::public.member_role, 'manager'::public.member_role]));
create policy categories_delete_admin on public.categories for delete to authenticated
  using (public.has_tenant_role(tenant_id, array['owner'::public.member_role, 'manager'::public.member_role]));

drop policy if exists locations_manage_admin on public.locations;
create policy locations_insert_admin on public.locations for insert to authenticated
  with check (public.has_tenant_role(tenant_id, array['owner'::public.member_role, 'manager'::public.member_role]));
create policy locations_update_admin on public.locations for update to authenticated
  using (public.has_tenant_role(tenant_id, array['owner'::public.member_role, 'manager'::public.member_role]))
  with check (public.has_tenant_role(tenant_id, array['owner'::public.member_role, 'manager'::public.member_role]));
create policy locations_delete_admin on public.locations for delete to authenticated
  using (public.has_tenant_role(tenant_id, array['owner'::public.member_role, 'manager'::public.member_role]));

drop policy if exists products_manage_admin on public.products;
create policy products_insert_admin on public.products for insert to authenticated
  with check (public.has_tenant_role(tenant_id, array['owner'::public.member_role, 'manager'::public.member_role]));
create policy products_update_admin on public.products for update to authenticated
  using (public.has_tenant_role(tenant_id, array['owner'::public.member_role, 'manager'::public.member_role]))
  with check (public.has_tenant_role(tenant_id, array['owner'::public.member_role, 'manager'::member_role]));
create policy products_delete_admin on public.products for delete to authenticated
  using (public.has_tenant_role(tenant_id, array['owner'::public.member_role, 'manager'::public.member_role]));

drop policy if exists memberships_manage_owner on public.memberships;
create policy memberships_insert_owner on public.memberships for insert to authenticated
  with check (public.has_tenant_role(tenant_id, array['owner'::public.member_role]));
create policy memberships_update_owner on public.memberships for update to authenticated
  using (public.has_tenant_role(tenant_id, array['owner'::public.member_role]))
  with check (public.has_tenant_role(tenant_id, array['owner'::public.member_role]));
create policy memberships_delete_owner on public.memberships for delete to authenticated
  using (public.has_tenant_role(tenant_id, array['owner'::public.member_role]));
