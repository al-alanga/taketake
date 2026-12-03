import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const transitionMigration = await readFile(
  new URL("../supabase/migrations/20261201120000_harden_order_transition_role_and_lifecycle.sql", import.meta.url),
  "utf8",
);
const orderActions = await readFile(
  new URL("../src/app/painel/encomendas/actions.ts", import.meta.url),
  "utf8",
);
const billingHistoryRoute = await readFile(
  new URL("../src/app/api/billing/payments/mine/route.ts", import.meta.url),
  "utf8",
);

test("order transition RPC serializes tenant lifecycle, membership and order authorization", () => {
  assert.match(transitionMigration, /security definer[\s\S]*set search_path = ''/i);
  assert.match(transitionMigration, /from public\.tenants t[\s\S]*where t\.id = p_tenant_id[\s\S]*for share/i);
  assert.match(transitionMigration, /from public\.memberships m[\s\S]*m\.tenant_id = p_tenant_id[\s\S]*m\.user_id = auth\.uid\(\)[\s\S]*for share/i);
  assert.match(transitionMigration, /from public\.orders o[\s\S]*o\.id = p_order_id and o\.tenant_id = p_tenant_id[\s\S]*for update/i);
  assert.match(transitionMigration, /where id = p_order_id[\s\S]*and tenant_id = p_tenant_id[\s\S]*and status = v_current_status/i);
  assert.match(transitionMigration, /revoke update on table public\.orders from public, anon, authenticated/i);
  assert.match(orderActions, /rpc\(["']transition_order_status["']/);
});

test("billing history validates tenant membership before privileged tenant-scoped queries", () => {
  const membershipCheck = billingHistoryRoute.indexOf('.from("memberships")');
  const privilegedClient = billingHistoryRoute.indexOf("createSupabaseClient(url,key");
  const paymentQuery = billingHistoryRoute.indexOf('.from("billing_payments")');
  const subscriptionQuery = billingHistoryRoute.indexOf('.from("tenant_subscriptions")');
  assert.ok(membershipCheck >= 0 && privilegedClient > membershipCheck);
  assert.ok(paymentQuery > privilegedClient && subscriptionQuery > privilegedClient);
  assert.match(billingHistoryRoute, /\.eq\("tenant_id",tenantId\)/);
  assert.match(billingHistoryRoute, /\.in\("role", \["owner",\s*"manager"\]\)/);
  assert.match(billingHistoryRoute, /Cache-Control", "no-store, private/);
});
