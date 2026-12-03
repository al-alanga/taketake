import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const migration = readFileSync(new URL("../supabase/migrations/20261128190000_m5_billing_workflows.sql", import.meta.url), "utf8");
const deferredMigration = readFileSync(new URL("../supabase/migrations/20261128203000_m5_defer_subscription_changes_until_payment_confirmation.sql", import.meta.url), "utf8");
const removeMpesaApiMigration = readFileSync(new URL("../supabase/migrations/20261129210000_remove_mpesa_api_integration.sql", import.meta.url), "utf8");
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
  assert.match(submitRoute, /storage\.from\("billing-proofs"\)\.download\(proofPath\)/);
  assert.match(submitRoute, /hasExpectedFileSignature\(actualMimeType, signature\)/);
  assert.match(submitRoute, /UUID filename directly under the tenant folder/);
  assert.match(submitRoute, /\(\?:pdf\|jpg\|png\|webp\)/);
  assert.match(submitRoute, /mimeType === "application\/pdf"/);
  assert.match(submitRoute, /mimeType === "image\/jpeg"/);
  assert.match(submitRoute, /mimeType === "image\/png"/);
  assert.match(submitRoute, /mimeType === "image\/webp"/);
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
  assert.match(route, /10 \* 1024 \* 1024/);
  assert.match(route, /Cache-Control.*no-store, private/); assert.match(route, /createSignedUploadUrl/);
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


test("idempotent retries return the persisted payment state instead of assuming a new submission", () => {
  assert.match(submitRoute, /select\("id,status,amount_minor,currency"\)/);
  assert.match(submitRoute, /status: savedPayment\.status/);
  assert.match(submitRoute, /\.eq\("id", paymentId\)[\s\S]*\.eq\("tenant_id", tenantId\)/);
  assert.match(deferredMigration, /where idempotency_key = p_idempotency_key/i);
  assert.match(deferredMigration, /if v_existing_tenant <> p_tenant_id then raise exception/);
  assert.match(deferredMigration, /requested_plan_code, requested_interval_months/i);
});

test("subscription plan changes are deferred until payment confirmation", () => {
  const submitFunction = deferredMigration.slice(deferredMigration.indexOf("create or replace function public.submit_billing_payment"), deferredMigration.indexOf("create or replace function public.review_billing_payment"));
  const reviewFunction = deferredMigration.slice(deferredMigration.indexOf("create or replace function public.review_billing_payment"));
  assert.match(submitFunction, /requested_plan_code, requested_interval_months/i);
  assert.doesNotMatch(submitFunction, /update public\.tenant_subscriptions set plan_code/i);
  assert.match(reviewFunction, /if p_decision = 'confirmed' and v_payment\.subscription_id is not null/i);
  assert.match(reviewFunction, /status = 'expired'/i);
  assert.match(reviewFunction, /plan_code = coalesce\(v_payment\.requested_plan_code, plan_code\)/i);
});

test("first-time rejected payment does not create a subscription before confirmation", () => {
  const latestMigration = readFileSync(new URL("../supabase/migrations/20261128210000_m5_no_subscription_before_payment_confirmation.sql", import.meta.url), "utf8");
  const submitFunction = latestMigration.slice(latestMigration.indexOf("create or replace function public.submit_billing_payment"), latestMigration.indexOf("create or replace function public.review_billing_payment"));
  const reviewFunction = latestMigration.slice(latestMigration.indexOf("create or replace function public.review_billing_payment"));
  assert.match(submitFunction, /Keep subscription_id NULL for a tenant with no existing subscription/i);
  assert.doesNotMatch(submitFunction, /insert into public\.tenant_subscriptions/i);
  assert.match(submitFunction, /v_subscription\.id/);
  assert.match(reviewFunction, /if p_decision = 'confirmed' then/i);
  assert.match(reviewFunction, /if v_payment\.subscription_id is null then[\s\S]*insert into public\.tenant_subscriptions/i);
  assert.match(reviewFunction, /status = p_decision/);
});

test("billing history refreshes immediately after a payment is submitted", () => {
  const history = readFileSync(new URL("../src/app/painel/faturacao/BillingHistory.tsx", import.meta.url), "utf8");
  assert.match(history, /addEventListener\("billing-payment-submitted"/);
  assert.match(history, /removeEventListener\("billing-payment-submitted"/);
  assert.match(history, /const onPaymentSubmitted=\(\)=>refresh\(\)/);
});

test("tenant billing history selects an authorised billing membership deterministically", () => {
  const historyApi = readFileSync(new URL("../src/app/api/billing/payments/mine/route.ts", import.meta.url), "utf8");
  assert.match(historyApi, /from\("memberships"\)[\s\S]*\.in\("role", \["owner", "manager"\]\)/);
  assert.match(historyApi, /const tenantId = new URL\(request\.url\)\.searchParams\.get\("tenantId"\)/);
  assert.match(historyApi, /\.eq\("tenant_id", tenantId\)\.in\("role", \["owner", "manager"\]\)/);
  assert.match(historyApi, /\.eq\("tenant_id",tenantId\)/);
});

test("billing plans and billing history resolve the same authorised tenant deterministically", () => {
  const plansApi = readFileSync(new URL("../src/app/api/billing/plans/route.ts", import.meta.url), "utf8");
  const historyApi = readFileSync(new URL("../src/app/api/billing/payments/mine/route.ts", import.meta.url), "utf8");
  for (const source of [plansApi, historyApi]) {
    assert.match(source, /\.in\("role", \["owner", "manager"\]\)/);
    assert.match(source, /\.eq\("tenant_id", tenantId\)/);
  }
});

test("admin proof access is platform-admin-only, short-lived and non-cacheable", () => {
  const proofRoute = readFileSync(new URL("../src/app/api/admin/billing-payments/[id]/proof/route.ts", import.meta.url), "utf8");
  assert.match(proofRoute, /from\("platform_admins"\)/);
  assert.match(proofRoute, /platform_admin_required/);
  assert.match(proofRoute, /createSignedUrl\(payment\.proof_storage_path, 60\)/);
  assert.match(proofRoute, /Cache-Control.*no-store/);
  assert.match(proofRoute, /invalid_payment_id/);
});

test("M-Pesa API configuration is removed while manual billing remains available", () => {
  assert.match(removeMpesaApiMigration, /drop table if exists public\.mpesa_configuration/i);
  for (const rpc of ["admin_save_mpesa_configuration", "admin_get_mpesa_configuration", "admin_get_mpesa_runtime_credentials"]) {
    assert.match(removeMpesaApiMigration, new RegExp("'" + rpc + "'"));
  }
  assert.match(removeMpesaApiMigration, /M-Pesa — carteira manual/);
  assert.match(removeMpesaApiMigration, /e-Mola — carteira manual/);
  assert.match(submitRoute, /mpesa_manual/);
  assert.match(submitRoute, /emola_manual/);
});

test("latest billing migration serializes idempotent submissions and rejects cross-tenant key reuse", () => {
  const latest = readFileSync(new URL("../supabase/migrations/20261128210000_m5_no_subscription_before_payment_confirmation.sql", import.meta.url), "utf8");
  const submitFunction = latest.slice(latest.indexOf("create or replace function public.submit_billing_payment"), latest.indexOf("create or replace function public.review_billing_payment"));
  assert.match(submitFunction, /pg_advisory_xact_lock\(hashtextextended\(p_tenant_id::text, 0\)\)/);
  assert.match(submitFunction, /if v_existing_tenant <> p_tenant_id then raise exception 'idempotency_key_conflict'/);
  assert.match(submitFunction, /select id, tenant_id into v_payment_id, v_existing_tenant[\s\S]*where idempotency_key = p_idempotency_key/);
  assert.match(submitFunction, /requested_plan_code, requested_interval_months/);
  assert.doesNotMatch(submitFunction, /insert into public\.tenant_subscriptions/i);
});

test("latest billing review creates or changes subscriptions only on confirmation and is service-role-only", () => {
  const latest = readFileSync(new URL("../supabase/migrations/20261128210000_m5_no_subscription_before_payment_confirmation.sql", import.meta.url), "utf8");
  const reviewFunction = latest.slice(latest.indexOf("create or replace function public.review_billing_payment"));
  assert.match(latest, /revoke all on function public\.review_billing_payment[\s\S]*from public, anon, authenticated/);
  assert.match(latest, /grant execute on function public\.review_billing_payment[\s\S]*to service_role/);
  assert.match(reviewFunction, /if v_payment\.status <> 'submitted' then raise exception 'payment_not_reviewable'/);
  assert.match(reviewFunction, /if p_decision = 'confirmed' then[\s\S]*insert into public\.tenant_subscriptions/);
  assert.match(reviewFunction, /failure_code = case when p_decision = 'rejected' then left\(coalesce\(p_failure_code/);
  assert.match(reviewFunction, /billing\.payment_reviewed/);
  assert.match(latest, /revoke all on function public\.review_billing_payment[\s\S]*from public, anon, authenticated/);
  assert.match(latest, /grant execute on function public\.review_billing_payment[\s\S]*to service_role/);
});

test("M5 billing foreign keys have covering indexes for review and subscription joins", () => {
  const migration = readFileSync(new URL("../supabase/migrations/20261128213000_m5_billing_foreign_key_indexes.sql", import.meta.url), "utf8");
  for (const indexName of [
    "billing_payments_requested_plan_code_idx",
    "billing_payments_reviewed_by_idx",
    "billing_payments_submitted_by_idx",
    "billing_payments_tenant_subscription_fk_idx",
    "tenant_subscriptions_plan_code_idx",
  ]) {
    assert.match(migration, new RegExp("create index if not exists " + indexName));
  }
});

test("all active billing and proof responses are non-cacheable", () => {
  const routes = [
    "../src/app/api/billing/payments/route.ts",
    "../src/app/api/billing/proofs/upload-url/route.ts",
    "../src/app/api/billing/payments/mine/route.ts",
    "../src/app/api/billing/payments/[id]/review/route.ts",
    "../src/app/api/admin/billing-payments/route.ts",
    "../src/app/api/admin/billing-payments/[id]/proof/route.ts",
  ];
  for (const route of routes) {
    const source = readFileSync(new URL(route, import.meta.url), "utf8");
    assert.match(source, /function noStoreJson\(body: unknown, init\?: ResponseInit\)/, route);
    assert.match(source, /headers\.set\("Cache-Control", "no-store, private"\)/, route);
    assert.equal((source.match(/NextResponse\.json\(/g) ?? []).length, 1, route + " should centralize all JSON responses");
  }
});
test("billing plans and billing page use deterministic authorised tenant resolution and no-store responses", () => {
  const plansApi = readFileSync(new URL("../src/app/api/billing/plans/route.ts", import.meta.url), "utf8");
  const page = readFileSync(new URL("../src/app/painel/faturacao/page.tsx", import.meta.url), "utf8");
  assert.match(plansApi, /function noStoreJson\(body: unknown, init\?: ResponseInit\)/);
  assert.match(plansApi, /headers\.set\("Cache-Control", "no-store, private"\)/);
  assert.equal((plansApi.match(/NextResponse\.json\(/g) ?? []).length, 1);
  assert.match(plansApi, /\.in\("role",\s*\["owner",\s*"manager"\]\)/);
  assert.match(plansApi, /\.eq\("tenant_id", tenantId\)/);
  assert.match(page, /\.in\("role",\s*\["owner",\s*"manager"\]\)/);
  assert.match(page, /\.order\("tenant_id",\s*\{\s*ascending:\s*true\s*\}\)/);
  assert.match(page, /params\.tenant \? memberships\.find/);
});

test("idempotency key is bound to tenant, plan, method, proof and submitter after lock", () => {
  const migration = readFileSync(new URL("../supabase/migrations/20261128222000_m5_bind_idempotency_request_fingerprint.sql", import.meta.url), "utf8");
  assert.match(migration, /select id, tenant_id, requested_plan_code, method, proof_storage_path, submitted_by into v_payment_id, v_existing_tenant, v_existing_plan, v_existing_method, v_existing_proof, v_existing_submitter[\s\S]*from public\.billing_payments where idempotency_key = p_idempotency_key/i);
  assert.match(migration, /v_existing_plan is distinct from p_plan_code or v_existing_method is distinct from p_method or v_existing_proof is distinct from p_proof_storage_path or v_existing_submitter is distinct from p_submitted_by/i);
  const transactionalTest = readFileSync(new URL("../supabase/tests/m5_billing_lifecycle.sql", import.meta.url), "utf8");
  assert.match(transactionalTest, /idempotent retry returned a different payment/i);
  assert.match(transactionalTest, /reused idempotency key with different plan was accepted/i);
  assert.match(transactionalTest, /reused idempotency key with different proof was accepted/i);
  assert.match(transactionalTest, /rejected payment left a subscription/i);
  assert.match(transactionalTest, /confirmation did not activate requested plan/i);
  assert.match(transactionalTest, /plan changed before payment confirmation/i);
  assert.match(transactionalTest, /duplicate review unexpectedly succeeded/i);
  assert.match(transactionalTest, /rollback;/i);
});

test("only one unresolved payment can exist per tenant and the API explains the conflict", () => {
  const migration = readFileSync(new URL("../supabase/migrations/20261128223000_m5_single_pending_payment_per_tenant.sql", import.meta.url), "utf8");
  const route = readFileSync(new URL("../src/app/api/billing/payments/route.ts", import.meta.url), "utf8");
  const form = readFileSync(new URL("../src/app/painel/faturacao/BillingPaymentForm.tsx", import.meta.url), "utf8");
  assert.match(migration, /exists \(select 1 from public[.]billing_payments where tenant_id = p_tenant_id and status = 'submitted'\)/i);
  assert.match(migration, /raise exception 'payment_already_pending'/i);
  assert.match(route, /payment_already_pending/);
  assert.match(route, /status = code === "payment_already_pending" \? 409/);
  assert.match(form, /payment_already_pending:"Já existe um pagamento pendente/);
  const transactionalTest = readFileSync(new URL("../supabase/tests/m5_billing_lifecycle.sql", import.meta.url), "utf8");
  assert.match(transactionalTest, /second pending payment was accepted/i);
});

test("M2 billing review validates rejection input and maps persistence failures to safe HTTP responses", () => {
  assert.match(reviewRoute, /rawFailureCode\.length > 80/);
  assert.match(reviewRoute, /test\(rawFailureCode\)/);
  assert.match(reviewRoute, /\\u0000-\\u001f\\u007f/);
  assert.match(reviewRoute, /catch \(cause\)[\s\S]*payment_review_unavailable[\s\S]*status: 503/);
  assert.match(reviewRoute, /error\?\.code === "P0002" \? 404/);
  assert.match(reviewRoute, /error\?\.code === "55000" \? 409/);
  assert.match(reviewRoute, /error\?\.code === "22023" \? 400/);
  assert.match(reviewRoute, /Cache-Control", "no-store, private"/);
});

test("M2 admin proof retrieval limits URL lifetime and fails closed on storage errors", () => {
  const proofRoute = readFileSync(new URL("../src/app/api/admin/billing-payments/[id]/proof/route.ts", import.meta.url), "utf8");
  assert.match(proofRoute, /from\("platform_admins"\)/);
  assert.match(proofRoute, /createSignedUrl\(payment\.proof_storage_path, 60\)/);
  assert.match(proofRoute, /if \(signError \|\| !data\?\.signedUrl\)/);
  assert.match(proofRoute, /catch \(cause\)[\s\S]*payment_proof_unavailable[\s\S]*status: 503/);
  assert.match(proofRoute, /Cache-Control", "no-store, private"/);
});

test("M2 tenant billing history requires owner/manager membership and fails closed on either query error", () => {
  const historyRoute = readFileSync(new URL("../src/app/api/billing/payments/mine/route.ts", import.meta.url), "utf8");
  assert.match(historyRoute, /\.in\("role", \["owner", "manager"\]\)/);
  assert.match(historyRoute, /\.eq\("tenant_id",tenantId\)/);
  assert.match(historyRoute, /catch \(error\)[\s\S]*billing_history_unavailable[\s\S]*status:\s*503/);
  assert.match(historyRoute, /if \(paymentsError \|\| subscriptionsError\) return noStoreJson\(\{error:"billing_history_unavailable"\},\{status:503\}\)/);
});


test("M2 billing review SECURITY DEFINER pins an empty search_path", () => {
  const hardening = readFileSync(new URL("../supabase/migrations/20261203100000_harden_billing_review_search_path.sql", import.meta.url), "utf8");
  const latest = readFileSync(new URL("../supabase/migrations/20261128210000_m5_no_subscription_before_payment_confirmation.sql", import.meta.url), "utf8");
  const reviewFunction = latest.slice(latest.indexOf("create or replace function public.review_billing_payment"), latest.indexOf("revoke all on function public.submit_billing_payment"));
  assert.match(hardening, /alter function public\\.review_billing_payment\\(uuid, public\\.billing_payment_status, text, uuid\\)[\\s\\S]*set search_path = ''/i);
  assert.match(reviewFunction, /auth\\.role\\(\\)/);
  assert.match(reviewFunction, /from public\\.billing_payments/i);
  assert.match(reviewFunction, /update public\\.billing_payments/i);
  assert.match(reviewFunction, /insert into public\\.audit_logs/i);
});
