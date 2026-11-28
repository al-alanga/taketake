import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../supabase/migrations/20261128232000_m6_customer_aggregate_lifecycle.sql", import.meta.url), "utf8");

test("M6 customer aggregates follow order completion and cancellation without double-counting", () => {
  assert.match(migration, /create or replace function public\.sync_customer_order_lifecycle\(\)/i);
  assert.match(migration, /new\.status = 'completed'/i);
  assert.match(migration, /old\.status is distinct from 'completed'/i);
  assert.match(migration, /lifetime_spend_minor = lifetime_spend_minor \+ new\.total_minor/i);
  assert.match(migration, /lifetime_spend_minor = greatest\(0, lifetime_spend_minor - old\.total_minor\)/i);
  assert.match(migration, /completed_orders_count = completed_orders_count \+ 1/i);
  assert.match(migration, /completed_orders_count = greatest\(0, completed_orders_count - 1\)/i);
  assert.match(migration, /orders_sync_customer_order_lifecycle/i);
  assert.match(migration, /security definer/i);
  assert.match(migration, /set search_path = ''/i);
});

test("M6 lifecycle updates are tenant-scoped and protected from direct client execution", () => {
  assert.match(migration, /where tenant_id = new\.tenant_id and id = new\.customer_id/i);
  assert.match(migration, /revoke all on function public\.sync_customer_order_lifecycle\(\) from public, anon, authenticated/i);
});
