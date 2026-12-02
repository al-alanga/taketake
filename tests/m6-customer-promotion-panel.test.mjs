import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const page = await readFile(new URL("../src/app/painel/fidelizacao/page.tsx", import.meta.url), "utf8");
const workspace = await readFile(new URL("../src/app/painel/page.tsx", import.meta.url), "utf8");
const actions = await readFile(new URL("../src/app/painel/fidelizacao/actions.ts", import.meta.url), "utf8");
const migration = await readFile(new URL("../supabase/migrations/20261128230000_m6_customer_loyalty_promotion_foundation.sql", import.meta.url), "utf8");

test("M6 customer and promotion panel is restricted to owner/manager and scopes every list to the current tenant", () => {
  assert.match(page, /auth\.getUser\(\)/);
  assert.match(page, /in\("role", \["owner", "manager"\]\)/);
  assert.match(page, /from\("customers"\)[\s\S]*?eq\("tenant_id", membership\.tenant_id\)/);
  assert.match(page, /from\("promotions"\)[\s\S]*?eq\("tenant_id", membership\.tenant_id\)/);
  assert.match(page, /\.limit\(100\)/);
  assert.match(workspace, /\/painel\/fidelizacao\?tenant=/);
});

test("M6 promotion mutations validate input server-side, scope by tenant, and default to inactive", () => {
  assert.match(actions, /in\("role", \["owner", "manager"\]\)/);
  assert.match(actions, /\^\[A-Z0-9\]\[A-Z0-9_-\]\{2,39\}\$/);
  assert.match(actions, /is_active: false/);
  assert.match(actions, /eq\("id", id\)\.eq\("tenant_id", tenantId\)/);
  assert.match(actions, /moneyToMinor/);
  assert.match(actions, /value \+ "\+02:00"/);
  assert.match(actions, /Math\.round\(value \* 100\)/);
});

test("M6 customer aggregate and loyalty ledger cannot be edited by browser clients", () => {
  assert.match(migration, /revoke insert, update, delete on public\.customers from public, anon, authenticated/i);
  assert.match(migration, /revoke insert, update, delete on public\.loyalty_points_ledger from public, anon, authenticated/i);
  assert.match(actions, /Keep numeric input intact until validation/);
  assert.ok(actions.includes(String.raw`const usageLimit = limitText ? (/^\d{1,10}$/.test(limitText)`));
  assert.ok(actions.includes(String.raw`const perCustomer = perCustomerText ? (/^\d{1,3}$/.test(perCustomerText)`));
  assert.match(actions, /usageLimit > 2147483647/);
  assert.match(actions, /perCustomer > 100/);
  assert.match(actions, /eq\("usage_count", promotion\.usage_count\)/);
});

test("M2 promotion creation and activation recover from persistence exceptions without leaking details", () => {
  assert.match(actions, /Promotion creation threw:/);
  assert.match(actions, /Promotion lookup threw:/);
  assert.match(actions, /Promotion status update threw:/);
  assert.match(actions, /&erro=guardar/);
  assert.match(actions, /\.eq\("tenant_id", tenantId\)/);
  assert.match(actions, /\.eq\("usage_count", promotion\.usage_count\)/);
});
