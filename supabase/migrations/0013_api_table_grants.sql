-- Restore least-privilege API grants for tenant operations.
-- RLS remains the row-level boundary; SQL grants are required before policies can apply.
-- Public clients may read only storefront tables, with RLS restricting rows.
revoke truncate, references, trigger on table
  public.tenants, public.memberships, public.locations, public.categories,
  public.products, public.orders, public.order_items, public.audit_logs
from anon, authenticated, service_role;

grant select on table public.tenants, public.products, public.categories to anon;
grant select on table
  public.tenants, public.memberships, public.locations, public.categories,
  public.products, public.orders, public.order_items, public.audit_logs
to authenticated;

-- RLS policies limit these operations to the appropriate tenant and role.
grant update on table public.tenants to authenticated;
grant insert, update, delete on table
  public.memberships, public.locations, public.categories, public.products
to authenticated;
grant update on table public.orders to authenticated;

-- No direct client writes to orders/items or audit log rows. Public checkout,
-- tracking and audit recording remain behind their server-side database functions.
