import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const [home, tenants, tenantDetail, plans, subscriptions, audit, actions, tenantActions, billingPage, billingUi] = await Promise.all([
  read("../src/app/admin/page.tsx"),
  read("../src/app/admin/estabelecimentos/page.tsx"),
  read("../src/app/admin/estabelecimentos/[tenantId]/page.tsx"),
  read("../src/app/admin/planos/page.tsx"),
  read("../src/app/admin/subscricoes/page.tsx"),
  read("../src/app/admin/auditoria/page.tsx"),
  read("../src/app/admin/actions.ts"),
  read("../src/app/admin/estabelecimentos/actions.ts"),
  read("../src/app/admin/billing/page.tsx"),
  read("../src/app/admin/billing/BillingPaymentsAdmin.tsx"),
]);

test("M1 home requires an authenticated user and platform-admin role before privileged data access", () => {
  assert.match(home, /auth\.getUser\(\)/);
  assert.match(home, /from\("platform_admins"\)/);
  assert.ok(home.indexOf('from("platform_admins")') < home.indexOf("process.env.SUPABASE_SERVICE_ROLE_KEY"));
  assert.match(home, /redirect\("\/admin\/acesso"\)/);
  assert.match(home, /redirect\("\/acesso\?erro=sem-permissao"\)/);
});

test("M1 admin modules check the platform-admin role before creating a service-role client", () => {
  for (const [name, source] of [["tenants", tenants], ["tenant detail", tenantDetail], ["plans", plans], ["subscriptions", subscriptions], ["audit", audit]]) {
    assert.match(source, /auth\.getUser\(\)/, name + " must resolve the session");
    assert.match(source, /from\("platform_admins"\)/, name + " must check the platform-admin role");
    assert.ok(source.indexOf('from("platform_admins")') < source.indexOf("SUPABASE_SERVICE_ROLE_KEY"), name + " must authorize before privileged access");
  }
});

test("M1 tenant detail rejects malformed tenant identifiers before privileged queries", () => {
  assert.match(tenantDetail, /uuidPattern|!\/\^\[0-9a-f\]/i);
  assert.match(tenantDetail, /redirect\("\/admin\/estabelecimentos\?erro=dados"\)/);
  assert.match(tenantDetail, /Promise\.all\(\[/);
  assert.match(tenantDetail, /\.eq\("tenant_id", tenantId\)/);
});

test("M1 tenant directory bounds search input and paginates results", () => {
  assert.match(tenants, /\.trim\(\)\.slice\(0, 80\)/);
  assert.match(tenants, /Math\.max\(1, Math\.min\(10000, requestedPage\)\)/);
  assert.match(tenants, /\.range\(from, from \+ 24\)/);
  assert.match(tenants, /\["trial", "active", "suspended", "closed"\]/);
});

test("M1 tenant lifecycle and team actions require platform-admin authorization", () => {
  assert.match(actions, /async function requirePlatformAdmin\(\)/);
  assert.match(actions, /from\("platform_admins"\)/);
  assert.match(actions, /await requirePlatformAdmin\(\)/);
  assert.match(actions, /admin_create_tenant/);
  assert.match(tenantActions, /changeTenantStatusAction|admin_change_tenant_status|change_tenant_status/i);
  assert.match(actions, /deleteUser\(ownerId\)/);
});

test("M1 onboarding validates email, tenant name and slug before creating a tenant", () => {
  assert.match(actions, /name\.length < 2 \|\| name\.length > 120/);
  assert.match(actions, /email\.length > 254/);
  assert.match(actions, /!\/\^\[a-z0-9\]/);
  assert.match(actions, /slug\.length < 2 \|\| slug\.length > 63/);
  assert.match(actions, /onboarding_tenant_name: name, onboarding_tenant_slug: slug/);
  assert.match(actions, /Compensate on failure/);
});

test("M1 plan management keeps the plan identifier stable in its update flow", () => {
  assert.match(plans, /Código fixo: \{plan\.code\}/);
  assert.match(plans, /updateSubscriptionPlanAction/);
  assert.match(plans, /features/);
  assert.match(plans, /is_active/);
  assert.match(plans, /SUPABASE_SERVICE_ROLE_KEY/);
});

test("M1 subscription administration is read-only and bounds pagination", () => {
  assert.match(subscriptions, /Esta vista é apenas de leitura/);
  assert.match(subscriptions, /Math\.max\(1, Math\.min\(10000, requestedPage\)\)/);
  assert.match(subscriptions, /\.range\(\(page - 1\) \* 25, page \* 25 - 1\)/);
  assert.match(subscriptions, /\.eq\("status", status\)/);
  assert.doesNotMatch(subscriptions, /\.update\(|\.delete\(/);
});

test("M1 audit viewer bounds filters, paginates and omits sensitive metadata fields", () => {
  assert.match(audit, /password\|secret\|token\|credential\|authorization\|phone\|email\|address\|proof\|key/i);
  assert.match(audit, /\.slice\(0, 8\)/);
  assert.match(audit, /String\(value\)\.slice\(0, 140\)/);
  assert.match(audit, /\.range\(\(page - 1\) \* 50, page \* 50 - 1\)/);
  assert.match(audit, /\["tenant", "billing_payment", "subscription", "subscription_plan", "platform_admin"\]/);
});

test("M1 billing page protects server-rendered payment review behind the platform-admin role", () => {
  assert.match(billingPage, /auth\.getUser\(\)/);
  assert.match(billingPage, /from\("platform_admins"\)/);
  assert.ok(billingPage.indexOf('from("platform_admins")') < billingPage.indexOf("SUPABASE_SERVICE_ROLE_KEY") || !billingPage.includes("SUPABASE_SERVICE_ROLE_KEY"));
  assert.match(billingPage, /BillingPaymentsAdmin/);
});

test("M1 billing UI only offers decisions for submitted payments and refreshes after review", () => {
  assert.match(billingUi, /payment\.status===\"submitted\"/);
  assert.match(billingUi, /review\(payment,\"confirmed\"\)/);
  assert.match(billingUi, /review\(payment,\"rejected\"\)/);
  assert.match(billingUi, /await load\(\)/);
  assert.match(billingUi, /role=\"status\"/);
  assert.match(billingUi, /role=\"alert\"/);
});

test("M1 private proof access is requested server-side and does not expose raw storage paths in the UI contract", () => {
  assert.match(billingUi, /method:\"POST\"/);
  assert.match(billingUi, /\/api\/admin\/billing-payments\/\$\{payment\.id\}\/proof/);
  assert.match(billingUi, /noopener,noreferrer/);
  assert.doesNotMatch(billingUi, /proof_storage_path/);
});


test("M1 tenant creation checks slug conflicts and compensates a failed tenant transaction", () => {
  const roleGate = actions.indexOf("await requirePlatformAdmin()");
  const serviceCredential = actions.indexOf("SUPABASE_SERVICE_ROLE_KEY");
  const slugLookup = actions.indexOf('from("tenants").select("id").eq("slug", slug)');
  const invitation = actions.indexOf("inviteUserByEmail(email");
  const createTenant = actions.indexOf('rpc("admin_create_tenant"');
  const cleanup = actions.indexOf("adminClient.auth.admin.deleteUser(ownerId)");
  assert.ok(roleGate >= 0 && serviceCredential > roleGate);
  assert.ok(slugLookup > roleGate && invitation > slugLookup && createTenant > invitation);
  assert.ok(cleanup > createTenant, "failed tenant creation should clean up a newly sent invitation");
  assert.match(actions, /slugConflict/);
  assert.match(actions, /createError \|\| !tenantId/);
});

test("M1 team invitation validates role and tenant before inviting or granting membership", () => {
  const start = actions.indexOf("export async function inviteTeamMemberAction");
  const teamAction = actions.slice(start);
  const validation = teamAction.indexOf('["owner", "manager", "staff", "kitchen"].includes(role)');
  const roleGate = teamAction.indexOf("await requirePlatformAdmin()");
  const serviceCredential = teamAction.indexOf("SUPABASE_SERVICE_ROLE_KEY");
  const tenantLookup = teamAction.indexOf('.from("tenants").select("id").eq("id", tenantId)');
  const invitation = teamAction.indexOf("inviteUserByEmail(email");
  const membership = teamAction.indexOf('.from("memberships").upsert(');
  assert.ok(validation >= 0 && roleGate > validation);
  assert.ok(serviceCredential > roleGate && tenantLookup > serviceCredential);
  assert.ok(invitation > tenantLookup && membership > invitation);
  const compensation = teamAction.indexOf("adminClient.auth.admin.deleteUser(invitation.user.id)");
  assert.ok(compensation > membership, "membership failure must compensate the newly created invitation");
  assert.match(teamAction, /if \(membershipError\)[\s\S]*?deleteUser\(invitation\.user\.id\)[\s\S]*?convite-associacao/);
  assert.match(teamAction, /uuidPattern\.test\(tenantId\)/);
  assert.match(teamAction, /convite-associacao/);
});

test("M1 tenant lifecycle action rechecks authorization and allowlists status before the database RPC", () => {
  const validation = tenantActions.indexOf("allowedStatuses.has(status)");
  const roleGate = tenantActions.indexOf("await requirePlatformAdmin()");
  const mutation = tenantActions.indexOf('rpc("admin_set_tenant_status"');
  assert.ok(validation >= 0 && roleGate > validation && mutation > roleGate);
  assert.match(tenantActions, /uuidPattern\.test\(tenantId\)/);
  assert.match(tenantActions, /redirect\("\/admin\/estabelecimentos\?actualizado=1"\)/);
});

test("M1 administrative pages never expose the Supabase service-role key to client-side configuration", () => {
  for (const [name, source] of [["home", home], ["tenant directory", tenants], ["tenant detail", tenantDetail], ["plans", plans], ["subscriptions", subscriptions], ["audit", audit], ["billing page", billingPage]]) {
    assert.doesNotMatch(source, /NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY/, name + " must not expose a public service-role variable");
  }
});

test("M1 tenant and audit pagination preserve active filters when moving between pages", () => {
  assert.match(tenants, /if \(query\) search\.set\("q", query\)/);
  assert.match(tenants, /if \(statusFilter\) search\.set\("estado", statusFilter\)/);
  assert.match(tenants, /search\.set\("page", String\(nextPage\)\)/);
  assert.match(audit, /if \(entityType\) search\.set\("tipo", entityType\)/);
  assert.match(audit, /if \(tenantId\) search\.set\("tenant", tenantId\)/);
  assert.match(audit, /if \(action\) search\.set\("acao", action\)/);
  assert.match(audit, /search\.set\("page", String\(nextPage\)\)/);
});
