import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const lifecycle = readFileSync(new URL("../supabase/migrations/20261128232000_m6_customer_aggregate_lifecycle.sql", import.meta.url), "utf8");
const safety = readFileSync(new URL("../supabase/migrations/20261128235000_m6_loyalty_balance_and_spend_safety.sql", import.meta.url), "utf8");

test("M6 customer aggregates follow order completion and cancellation without double-counting", () => {
  assert.match(lifecycle, /create or replace function public\.apply_order_loyalty_transition\(\)/i);
  assert.match(lifecycle, /new\.status = 'completed' and old\.status <> 'completed'/i);
  assert.match(lifecycle, /old\.status = 'completed' and v_customer_id is not null/i);
  assert.match(lifecycle, /lifetime_spend_minor = lifetime_spend_minor \+ greatest\(new\.total_minor, 0\)/i);
  assert.match(lifecycle, /completed_orders_count = completed_orders_count \+ 1/i);
  assert.match(safety, /completed_orders_count = greatest\(0, completed_orders_count - 1\)/i);
  assert.doesNotMatch(safety, /lifetime_spend_minor\s*=\s*greatest\(0, lifetime_spend_minor - greatest\(old\.total_minor, 0\)\)/i);
  assert.match(safety, /on conflict \(tenant_id, order_id, entry_type\) do nothing/i);
  assert.match(safety, /security definer/i);
  assert.match(safety, /set search_path = ''/i);
});

test("M6 loyalty reversals are idempotent, capped at available points, and only reverse points earned", () => {
  assert.match(lifecycle, /from public\.loyalty_points_ledger l[\s\S]*?l\.entry_type = 'earn'[\s\S]*?on conflict \(tenant_id, order_id, entry_type\) do nothing/i);
  assert.match(safety, /select l\.points_delta into v_earned_points[\s\S]*?l\.entry_type = 'earn'/i);
  assert.match(safety, /least\(v_earned_points::bigint, greatest\(coalesce\(v_available_points, 0\), 0\)\)::integer/i);
  assert.match(safety, /'reversal'[\s\S]*?-v_points/i);
  assert.match(safety, /if v_points > 0 then/i);
  assert.match(safety, /on conflict \(tenant_id, order_id, entry_type\) do nothing/i);
});

test("M6 ledger balance is updated only by the server-side insert trigger", () => {
  const foundation = readFileSync(new URL("../supabase/migrations/20261128230000_m6_customer_loyalty_promotion_foundation.sql", import.meta.url), "utf8");
  assert.match(foundation, /create or replace function public\.apply_loyalty_ledger_balance\(\)[\s\S]*?loyalty_points_balance = loyalty_points_balance \+ new\.points_delta/i);
  assert.match(foundation, /create trigger loyalty_ledger_update_balance[\s\S]*?after insert on public\.loyalty_points_ledger[\s\S]*?execute function public\.apply_loyalty_ledger_balance\(\)/i);
  assert.match(foundation, /revoke insert, update, delete on public\.loyalty_points_ledger from public, anon, authenticated/i);
  assert.match(foundation, /unique \(tenant_id, order_id, entry_type\)/i);
});

test("M6 lifecycle updates are tenant-scoped and protected from direct client execution", () => {
  assert.match(lifecycle, /where o\.id = new\.id and o\.tenant_id = new\.tenant_id/i);
  assert.match(lifecycle, /where tenant_id = new\.tenant_id and id = v_customer_id/i);
  assert.match(lifecycle, /revoke all on function public\.apply_order_loyalty_transition\(\) from public, anon, authenticated/i);
  assert.match(safety, /revoke all on function public\.apply_order_loyalty_transition\(\) from public, anon, authenticated/i);
});
