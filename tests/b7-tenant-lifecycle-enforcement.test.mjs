import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(new URL("../supabase/migrations/20261129102240_b7_enforce_tenant_lifecycle.sql", import.meta.url), "utf8");
const helper = await readFile(new URL("../src/lib/tenant-lifecycle.ts", import.meta.url), "utf8");
const catalogActions = await readFile(new URL("../src/app/painel/catalogo/actions.ts", import.meta.url), "utf8");
const orderActions = await readFile(new URL("../src/app/painel/encomendas/actions.ts", import.meta.url), "utf8");
const catalogPage = await readFile(new URL("../src/app/painel/catalogo/page.tsx", import.meta.url), "utf8");
const ordersPage = await readFile(new URL("../src/app/painel/encomendas/page.tsx", import.meta.url), "utf8");
const kitchenPage = await readFile(new URL("../src/app/cozinha/page.tsx", import.meta.url), "utf8");
const dashboard = await readFile(new URL("../src/app/painel/page.tsx", import.meta.url), "utf8");

test("B7 lifecycle blocks role-based writes and privileged order transitions for suspended/closed tenants", () => {
  assert.match(migration, /t\.status in \('trial'::public\.tenant_status, 'active'::public\.tenant_status\)/);
  assert.match(migration, /transition_order_status/);
  assert.match(migration, /t\.status in \('trial'::public\.tenant_status, 'active'::public\.tenant_status\)/);
  assert.match(migration, /grant execute on function public\.has_tenant_role\(uuid, public\.member_role\[\]\) to authenticated/i);
});

test("B7 operational UI and server actions fail closed while billing remains accessible", async () => {
  assert.match(helper, /operationalStatuses\.has\(status\)/);
  assert.match(catalogActions, /isTenantOperational\(membership\.tenant_id\)/);
  assert.match(orderActions, /isTenantOperational\(membership\.tenant_id\)/);
  assert.match(catalogPage, /estabelecimento-suspenso/);
  assert.match(ordersPage, /estabelecimento-suspenso/);
  assert.match(kitchenPage, /estabelecimento-suspenso/);
  assert.match(dashboard, /Operação|estabelecimento-suspenso|suspenso|inactivo/i);
  assert.match(dashboard, /\/painel\/faturacao/);
  const plansApi = await readFile(new URL("../src/app/api/billing/plans/route.ts", import.meta.url), "utf8");
  const historyApi = await readFile(new URL("../src/app/api/billing/payments/mine/route.ts", import.meta.url), "utf8");
  const paymentApi = await readFile(new URL("../src/app/api/billing/payments/route.ts", import.meta.url), "utf8");
  const uploadApi = await readFile(new URL("../src/app/api/billing/proofs/upload-url/route.ts", import.meta.url), "utf8");
  assert.match(helper, /BILLABLE_TENANT_STATUSES = \["trial", "active", "suspended"\]/);
  assert.match(plansApi, /isTenantBillable\(tenantId\)/);
  assert.doesNotMatch(historyApi, /isTenantOperational\(tenantId\)/);
  assert.match(paymentApi, /isTenantBillable\(tenantId\)/);
  assert.match(uploadApi, /isTenantBillable\(tenantId\)/);
});

test("closed tenant billing retains history but hides new payment submission UI", async () => {
  const billingPage = await readFile(new URL("../src/app/painel/faturacao/page.tsx", import.meta.url), "utf8");
  assert.match(billingPage, /isTenantBillableStatus\(tenant\?\.status\)/);
  assert.match(billingPage, /<BillingHistory tenantId=\{membership\.tenant_id\} \/>/);
  assert.match(billingPage, /Pagamentos novos indisponíveis/);
  assert.match(billingPage, /<BillingPaymentForm tenantId=\{membership\.tenant_id\} \/>/);
});
