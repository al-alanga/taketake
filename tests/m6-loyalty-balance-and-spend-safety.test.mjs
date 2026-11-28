import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../supabase/migrations/20261128235000_m6_loyalty_balance_and_spend_safety.sql", import.meta.url), "utf8");

test("M6 loyalty reversal is capped by available points and cannot make balance negative", () => {
  assert.match(migration, /select c\.loyalty_points_balance into v_available_points[\s\S]*?for update/i);
  assert.match(migration, /least\(v_earned_points::bigint, greatest\(coalesce\(v_available_points, 0\), 0\)\)::integer/i);
  assert.match(migration, /if v_points > 0 then[\s\S]*?entry_type, points_delta, note[\s\S]*?'reversal'[\s\S]*?-v_points/i);
  assert.match(migration, /on conflict \(tenant_id, order_id, entry_type\) do nothing/i);
});

test("M6 preserves lifetime spend when cancellation does not issue a monetary refund", () => {
  assert.match(migration, /retain it unless a separate refund is recorded/i);
  assert.match(migration, /set completed_orders_count = greatest\(0, completed_orders_count - 1\),\s*updated_at/i);
  assert.doesNotMatch(migration, /set completed_orders_count = greatest\(0, completed_orders_count - 1\),\s*lifetime_spend_minor\s*=/i);
});

test("M6 avoids zero-delta reversal entries and records partial reversal semantics", () => {
  assert.match(migration, /if v_points > 0 then/i);
  assert.match(migration, /'Reversão parcial: pontos disponíveis; pontos já utilizados preservados'/i);
  assert.match(migration, /'Reversão por cancelamento'/i);
});
