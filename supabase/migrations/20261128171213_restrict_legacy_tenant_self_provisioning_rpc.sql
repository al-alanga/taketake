-- Restrict the legacy tenant self-provisioning RPC.
-- Tenant creation is performed through the platform-admin workflow using admin_create_tenant.
revoke execute on function public.create_tenant_for_current_user(text, text) from authenticated;
