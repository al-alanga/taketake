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

const removeMpesaApiMigration = readFileSync(new URL("../supabase/migrations/20261129210000_remove_mpesa_api_integration.sql", import.meta.url), "utf8");

test("M-Pesa API secrets, configuration table and privileged RPCs are removed", () => {
  assert.match(removeMpesaApiMigration, /drop table if exists public\.mpesa_configuration/i);
  assert.match(removeMpesaApiMigration, /vault\.delete_secret/i);
  for (const rpc of ["admin_save_mpesa_configuration", "admin_get_mpesa_configuration", "admin_get_mpesa_runtime_credentials"]) {
    assert.match(removeMpesaApiMigration, new RegExp("'" + rpc + "'"));
  }
  assert.match(removeMpesaApiMigration, /M-Pesa — carteira manual/);
  assert.match(removeMpesaApiMigration, /Transferência bancária/);
});
