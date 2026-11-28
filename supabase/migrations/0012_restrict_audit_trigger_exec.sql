-- The audit function is invoked by a database trigger, not directly by API clients.
-- Revoke direct RPC execution while preserving trigger behaviour.
revoke all on function public.audit_order_status_change() from public, anon, authenticated;
