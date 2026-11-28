-- Restore server-side service_role access for explicit backend workflows.
-- This role bypasses RLS but still needs SQL privileges; do not grant TRUNCATE,
-- REFERENCES or TRIGGER. Client-facing roles remain governed by migration 0013.
grant select, insert, update, delete on table
  public.tenants, public.memberships, public.locations, public.categories,
  public.products, public.orders, public.order_items, public.audit_logs,
  public.leads
to service_role;

revoke truncate, references, trigger on table
  public.tenants, public.memberships, public.locations, public.categories,
  public.products, public.orders, public.order_items, public.audit_logs,
  public.leads
from service_role;
