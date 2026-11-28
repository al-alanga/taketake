import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const migration = readFileSync(new URL("../supabase/migrations/20261128192000_m5_mpesa_admin_configuration.sql", import.meta.url), "utf8");
const route = readFileSync(new URL("../src/app/api/admin/mpesa-configuration/route.ts", import.meta.url), "utf8");
const page = readFileSync(new URL("../src/app/admin/mpesa/page.tsx", import.meta.url), "utf8");
test("M-Pesa credentials are stored in Vault and never returned by configuration reads", () => {
  assert.match(migration, /vault\.create_secret/);
  assert.match(migration, /vault\.update_secret/);
  assert.match(migration, /vault\.decrypted_secrets/);
  assert.match(migration, /credentials_secret_id/);
  assert.match(migration, /revoke all on function public\.admin_get_mpesa_runtime_credentials[\s\S]*from public, anon, authenticated/i);
  assert.match(migration, /grant execute on function public\.admin_get_mpesa_runtime_credentials[\s\S]*to service_role/i);
  assert.match(migration, /'credentials_configured'/);
  assert.doesNotMatch(migration, /return jsonb_build_object\([\s\S]{0,300}'api_key'/i);
});
test("M-Pesa configuration endpoints and UI are super-admin protected", () => {
  assert.match(route, /platform_admins/);
  assert.match(route, /admin_save_mpesa_configuration/);
  assert.match(route, /provide_both_credentials_or_leave_both_blank/);
  assert.match(page, /name="apiKey"/);
  assert.match(page, /name="publicKey"/);
  assert.match(page, /type="password"/);
  assert.match(page, /sandbox/);
  assert.match(page, /production/);
  assert.match(page, /credentialsConfigured/);
});