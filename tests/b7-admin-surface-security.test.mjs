import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const [billingPage, billingApi, reviewApi, proofApi, plansPage, subscriptionsPage, auditPage, tenantDetail, billingUi] = await Promise.all([
  read("../src/app/admin/billing/page.tsx"),
  read("../src/app/api/admin/billing-payments/route.ts"),
  read("../src/app/api/billing/payments/[id]/review/route.ts"),
  read("../src/app/api/admin/billing-payments/[id]/proof/route.ts"),
  read("../src/app/admin/planos/page.tsx"),
  read("../src/app/admin/subscricoes/page.tsx"),
  read("../src/app/admin/auditoria/page.tsx"),
  read("../src/app/admin/estabelecimentos/[tenantId]/page.tsx"),
  read("../src/app/admin/billing/BillingPaymentsAdmin.tsx"),
]);

function assertAdminGateBeforeServiceKey(source, label) {
  const roleCheck = source.indexOf('from("platform_admins")');
  const serviceKey = source.indexOf("SUPABASE_SERVICE_ROLE_KEY");
  assert.ok(roleCheck >= 0, label + ": missing platform-admin role check");
  if (source.includes("function getAdminClient()") && source.includes("const admin = getAdminClient()")) {
    assert.ok(source.indexOf("const admin = getAdminClient()") > roleCheck, label + ": privileged client is created before role check");
  } else if (serviceKey >= 0) {
    assert.ok(serviceKey > roleCheck, label + ": privileged service key is accessed before role check");
  }
  assert.doesNotMatch(source, /NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY/);
}

test("all privileged B7 server surfaces verify platform-admin role before service credentials", () => {
  for (const [source, label] of [
    [billingPage, "billing page"],
    [billingApi, "billing list API"],
    [reviewApi, "payment review API"],
    [proofApi, "payment proof API"],
    [plansPage, "plan management"],
    [subscriptionsPage, "subscription directory"],
    [auditPage, "audit viewer"],
    [tenantDetail, "tenant detail"],
  ]) assertAdminGateBeforeServiceKey(source, label);
});

test("billing list endpoint is read-only, bounded, and non-cacheable", () => {
  assert.match(billingApi, /export async function GET/);
  assert.match(billingApi, /\.limit\(100\)/);
  assert.match(billingApi, /Cache-Control/);
  assert.match(billingApi, /status: 401/);
  assert.match(billingApi, /status: 403/);
  assert.match(billingApi, /status: 503/);
  assert.doesNotMatch(billingApi, /export async function POST/);
  assert.match(billingApi, /proof_storage_path, \.\.\.payment/);
  assert.match(billingApi, /has_proof: Boolean\(proof_storage_path\)/);
  assert.doesNotMatch(billingApi, /payments: data \?\? \[\]/);
});

test("payment review validates identity and decision before invoking the audited RPC", () => {
  assert.match(reviewApi, /authentication_required/);
  assert.match(reviewApi, /platform_admin_required/);
  assert.match(reviewApi, /invalid_payment_id/);
  assert.match(reviewApi, /invalid_json/);
  assert.match(reviewApi, /decision !== "confirmed" && decision !== "rejected"/);
  assert.match(reviewApi, /rpc\("review_billing_payment"/);
  assert.match(reviewApi, /p_reviewed_by: user\.id/);
  assert.match(reviewApi, /payment_not_reviewable/);
  assert.match(reviewApi, /Cache-Control/);
});

test("payment proof endpoint requires platform admin and returns short-lived signed URL only", () => {
  assert.match(proofApi, /platform_admin_required/);
  assert.match(proofApi, /invalid_payment_id/);
  assert.match(proofApi, /from\("billing-proofs"\)\s*\.createSignedUrl\(payment\.proof_storage_path, 60\)/);
  assert.match(proofApi, /Cache-Control/);
  assert.doesNotMatch(proofApi, /download\(/);
});

test("billing UI exposes only manual payment review and never refers to an automated M-Pesa flow", () => {
  assert.match(billingPage, /Todos os pagamentos de subscrição são validados manualmente/);
  assert.match(billingUi, /payment\.status===\"submitted\"/);
  assert.match(billingUi, /noopener,noreferrer/);
  assert.match(billingUi, /Abrir comprovativo privado/);
  assert.match(billingUi, /payment\.has_proof/);
  assert.doesNotMatch(billingUi, /proof_storage_path|mpesa_api|M-Pesa automáticos/);
});

test("plan changes validate input and call the server-side audited RPC", () => {
  assert.match(plansPage, /name\.length < 2 \|\| name\.length > 100/);
  assert.match(plansPage, /\[1,3,6,12\]\.includes\(interval\)/);
  assert.match(plansPage, /rpc\("admin_update_subscription_plan"/);
  assert.match(plansPage, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(plansPage, /Desactivar um plano impede novas adesões/);
});

test("subscription directory has allowlisted status filters, bounded pagination, and read-only semantics", () => {
  assert.match(subscriptionsPage, /\[\"trialing\", \"active\", \"past_due\", \"cancelled\", \"expired\"\]/);
  assert.match(subscriptionsPage, /Math\.max\(1, Math\.min\(10000, requestedPage\)\)/);
  assert.match(subscriptionsPage, /\.range\(\(page - 1\) \* 25, page \* 25 - 1\)/);
  assert.match(subscriptionsPage, /Esta vista é apenas de leitura/);
  assert.doesNotMatch(subscriptionsPage, /rpc\(/);
});

test("audit and tenant detail views bound output and validate tenant identifiers", () => {
  assert.match(auditPage, /\.range\(\(page - 1\) \* 50, page \* 50 - 1\)/);
  assert.match(auditPage, /password\|secret\|token\|credential\|authorization\|phone\|email\|address\|proof\|key/i);
  assert.match(tenantDetail, /invalid UUID|admin\/estabelecimentos\?erro=dados/);
  assert.match(tenantDetail, /Promise\.all\(/);
  assert.match(tenantDetail, /limit\(10\)/);
});


const lifecycleMigration = await read("../supabase/migrations/20261129102240_b7_enforce_tenant_lifecycle.sql");

test("tenant lifecycle migration is version-aligned with production and serializes order transitions against suspension", () => {
  assert.match(lifecycleMigration, /create or replace function public\.has_tenant_role/);
  assert.match(lifecycleMigration, /t\.status in \('trial'::public\.tenant_status, 'active'::public\.tenant_status\)/);
  assert.match(lifecycleMigration, /for share/);
  assert.match(lifecycleMigration, /revoke all on function public\.transition_order_status\(uuid, uuid, text\) from public, anon/);
  assert.match(lifecycleMigration, /grant execute on function public\.transition_order_status\(uuid, uuid, text\) to authenticated/);
});

test("lifecycle status mutation is transactionally audited and idempotent", async () => {
  const source = await read("../supabase/migrations/20261129100000_b7_platform_tenant_lifecycle.sql");
  assert.match(source, /for update/);
  assert.match(source, /if v_old_status = p_status then/);
  assert.match(source, /'platform\.tenant_status_changed'/);
  assert.match(source, /insert into public\.audit_logs/);
  assert.match(source, /revoke all on function public\.admin_set_tenant_status\(uuid, public\.tenant_status\) from public, anon/);
  assert.match(source, /grant execute on function public\.admin_set_tenant_status\(uuid, public\.tenant_status\) to authenticated/);
});
