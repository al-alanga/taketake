import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../supabase/migrations/20261128200000_m5_billing_audit_trail.sql", import.meta.url), "utf8");
const reviewRoute = readFileSync(new URL("../src/app/api/billing/payments/[id]/review/route.ts", import.meta.url), "utf8");
const mpesaRoute = readFileSync(new URL("../src/app/api/admin/mpesa-configuration/route.ts", import.meta.url), "utf8");

test("billing review audit is atomic and only callable by service_role", () => {
  assert.match(migration, /function public\.review_billing_payment/i);
  assert.match(migration, /auth\.role\(\) <> 'service_role'/i);
  assert.match(migration, /for update/i);
  assert.match(migration, /status <> 'submitted'/i);
  assert.match(migration, /billing\.payment_reviewed/i);
  assert.match(migration, /revoke all on function public\.review_billing_payment[\s\S]*from public, anon, authenticated/i);
  assert.match(migration, /grant execute on function public\.review_billing_payment[\s\S]*to service_role/i);
  assert.match(reviewRoute, /p_reviewed_by: user\.id/);
});

test("M-Pesa credential changes are stored in Vault and never written to audit metadata", () => {
  assert.match(migration, /vault\.create_secret/i);
  assert.match(migration, /vault\.update_secret/i);
  assert.match(migration, /billing\.mpesa_configuration_updated/i);
  assert.match(migration, /'credentials_rotated'/i);
  const auditStart = migration.indexOf("jsonb_build_object('environment',p_environment");
  const auditEnd = migration.indexOf("));", auditStart);
  const auditMetadata = migration.slice(auditStart, auditEnd);
  assert.doesNotMatch(auditMetadata, /['"](api_key|public_key)['"]\s*:/i);
  assert.match(auditMetadata, /'credentials_rotated'/i);
  assert.match(migration, /revoke all on function public\.admin_save_mpesa_configuration[\s\S]*from public, anon, authenticated/i);
  assert.match(migration, /grant execute on function public\.admin_save_mpesa_configuration[\s\S]*to service_role/i);
  assert.match(mpesaRoute, /platform_admin_required/);
  assert.match(mpesaRoute, /admin_save_mpesa_configuration/);
});
