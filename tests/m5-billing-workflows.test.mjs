import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const migration = readFileSync(new URL("../supabase/migrations/20261128190000_m5_billing_workflows.sql", import.meta.url), "utf8");
const submitRoute = readFileSync(new URL("../src/app/api/billing/payments/route.ts", import.meta.url), "utf8");
const reviewRoute = readFileSync(new URL("../src/app/api/billing/payments/[id]/review/route.ts", import.meta.url), "utf8");
test("billing submission is atomic, plan-priced, tenant-scoped and idempotent", () => {
  assert.match(migration, /function public\.submit_billing_payment/i);
  assert.match(migration, /from public\.subscription_plans[\s\S]*where code = p_plan_code and is_active = true/i);
  assert.match(migration, /on conflict \(idempotency_key\) do nothing/i);
  assert.match(migration, /p_proof_storage_path not like p_tenant_id::text/i);
  assert.match(migration, /revoke all on function public\.submit_billing_payment[\s\S]*from public, anon, authenticated/i);
  assert.match(submitRoute, /getUser/);
  assert.match(submitRoute, /from\("memberships"\)[\s\S]*tenant_id.*role/i);
  assert.match(submitRoute, /\["owner", "manager"\]/);
  assert.match(submitRoute, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(submitRoute, /payment_proof_not_found/);
  assert.match(submitRoute, /p_submitted_by: user.id/);
});
test("payment review requires platform admin and only accepts terminal manual decisions", () => {
  assert.match(migration, /function public\.review_billing_payment/i);
  assert.match(migration, /p_decision not in \('confirmed', 'rejected'\)/i);
  assert.match(migration, /status <> 'submitted'/i);
  assert.match(migration, /current_period_end = now\(\) \+ make_interval\(months => billing_interval_months\)/i);
  assert.match(reviewRoute, /from\("platform_admins"\)/);
  assert.match(reviewRoute, /decision !== "confirmed" && decision !== "rejected"/);
  assert.match(reviewRoute, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(reviewRoute, /p_reviewed_by: user.id/);
});
test("proof upload URL is authenticated, tenant-scoped, private and size/type limited", () => {
  const route = readFileSync(new URL("../src/app/api/billing/proofs/upload-url/route.ts", import.meta.url), "utf8");
  assert.match(route, /getUser/); assert.match(route, /\["owner", "manager"\]/);
  assert.match(route, /10 \* 1024 \* 1024/); assert.match(route, /createSignedUploadUrl/);
  assert.match(migration, /values \('billing-proofs', 'billing-proofs', false/i);
});
test("admin and tenant billing views expose the plan requested for each payment", () => {
  const adminApi = readFileSync(new URL("../src/app/api/admin/billing-payments/route.ts", import.meta.url), "utf8");
  const adminUi = readFileSync(new URL("../src/app/admin/billing/BillingPaymentsAdmin.tsx", import.meta.url), "utf8");
  const tenantApi = readFileSync(new URL("../src/app/api/billing/payments/mine/route.ts", import.meta.url), "utf8");
  const tenantUi = readFileSync(new URL("../src/app/painel/faturacao/BillingHistory.tsx", import.meta.url), "utf8");
  for (const source of [adminApi, tenantApi]) {
    assert.match(source, /requested_plan_code/);
    assert.match(source, /requested_interval_months/);
  }
  for (const source of [adminUi, tenantUi]) assert.match(source, /Plano solicitado/);
});
