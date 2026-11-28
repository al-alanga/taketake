-- Restore least-privilege API grants for tenant operations.
-- RLS remains the row-level boundary; SQL grants are required before policies can apply.
-- Public clients may read storefront tables, with RLS restricting rows.
revoke all privileges on table
  public.tenants, public.memberships, public.locations, public.categories,
  public.products, public.orders, public.order_items, public.audit_logs
from public, anon, authenticated;

revoke truncate, references, trigger on table
  public.tenants, public.memberships, public.locations, public.categories,
  public.products, public.orders, public.order_items, public.audit_logs
from public, anon, authenticated, service_role;

grant select on table public.tenants, public.products, public.categories to anon;
grant select on table
  public.tenants, public.memberships, public.locations, public.categories,
  public.products, public.orders, public.order_items, public.audit_logs
to authenticated;

-- Restrict tenant updates to storefront settings. In particular, API users
-- cannot directly change tenant status or slug using broad table-level UPDATE.
grant update (name, timezone, currency, brand) on public.tenants to authenticated;

-- Keep ownership/member management behind its owner-only RLS policy.
grant insert, delete on table public.memberships to authenticated;
grant update (role) on public.memberships to authenticated;

-- Catalog and location writes are limited to business fields; tenant_id and
-- primary keys are not directly updateable through the API.
grant insert, delete on table public.locations, public.categories, public.products to authenticated;
grant update (name, address, phone, is_active) on public.locations to authenticated;
grant update (name, sort_order, is_active) on public.categories to authenticated;
grant update (category_id, name, description, image_url, price_minor, status, sort_order)
  on public.products to authenticated;

-- Only expose the columns used by the server action's compare-and-set status
-- transition. RLS scopes the row to a tenant and permitted operational role.
-- No direct INSERT/DELETE or item/audit writes are granted to API users.
grant update (status, updated_at) on public.orders to authenticated;

-- Public checkout, tracking and audit recording remain behind server-side functions.
