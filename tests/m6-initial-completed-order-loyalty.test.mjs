import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../supabase/migrations/20261128233000_m6_seed_loyalty_for_existing_completed_orders.sql", import.meta.url), "utf8");

test("M6 seeds loyalty points when a completed order receives its customer profile after insert", () => {
  assert.match(migration, /create or replace function public\.ensure_completed_order_loyalty_earn\(\)/i);
  assert.match(migration, /new\.customer_id is null or new\.status <> 'completed'/i);
  assert.match(migration, /floor\(greatest\(new\.total_minor, 0\)::numeric \/ 10000\)::integer/i);
  assert.match(migration, /after update of customer_id on public\.orders/i);
  assert.match(migration, /new\.customer_id is distinct from old\.customer_id and new\.status = 'completed'/i);
  assert.match(migration, /on conflict \(tenant_id, order_id, entry_type\) do nothing/i);
  assert.match(migration, /security definer[\s\S]*?set search_path = ''/i);
  assert.match(migration, /revoke all on function public\.ensure_completed_order_loyalty_earn\(\) from public, anon, authenticated/i);
});
