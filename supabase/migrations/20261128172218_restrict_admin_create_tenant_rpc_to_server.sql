-- Restrict direct authenticated execution of the tenant provisioning RPC.
-- The following migration restores this grant because the function checks auth.uid()
-- and is_platform_admin(); the server-action must preserve the end-user JWT.
revoke execute on function public.admin_create_tenant(text, text, uuid) from authenticated;
