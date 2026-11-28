-- Restore authenticated execution for the guarded tenant provisioning RPC.
-- The function deliberately requires auth.uid() and public.is_platform_admin();
-- service-role calls have no end-user JWT and would fail the guard.
grant execute on function public.admin_create_tenant(text, text, uuid) to authenticated;
