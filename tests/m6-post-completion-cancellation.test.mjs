import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../supabase/migrations/20261128234000_m6_post_completion_cancellation_audit.sql", import.meta.url), "utf8");
const lifecycle = readFileSync(new URL("../supabase/migrations/20261128232000_m6_customer_aggregate_lifecycle.sql", import.meta.url), "utf8");
const safety = readFileSync(new URL("../supabase/migrations/20261128235000_m6_loyalty_balance_and_spend_safety.sql", import.meta.url), "utf8");
const originalAudit = readFileSync(new URL("../supabase/migrations/0010_order_status_audit.sql", import.meta.url), "utf8");

test("M6 permits post-completion cancellation only as an owner/manager correction", () => {
  assert.match(migration, /v_current_status = 'completed'::public\.order_status[\s\S]*?v_next_status = 'cancelled'::public\.order_status/i);
  assert.match(migration, /v_role not in \('owner'::public\.member_role, 'manager'::public\.member_role\)/i);
  assert.match(migration, /v_role = 'kitchen'::public\.member_role[\s\S]*?v_next_status not in \('preparing'::public\.order_status, 'ready'::public\.order_status\)/i);
  assert.match(migration, /where o\.id = p_order_id and o\.tenant_id = p_tenant_id/i);
  assert.match(migration, /for update/i);
  assert.match(migration, /does not issue a monetary refund/i);
});

test("M6 keeps one audit event and records the exceptional correction semantics", () => {
  assert.match(originalAudit, /create or replace function public\.audit_order_status_change/i);
  assert.match(migration, /create or replace function public\.audit_order_status_change/i);
  assert.match(migration, /'post_completion_correction'[\s\S]*?old\.status = 'completed'::public\.order_status and new\.status = 'cancelled'::public\.order_status/i);
  assert.match(migration, /'loyalty_reversal_expected'[\s\S]*?old\.status = 'completed'::public\.order_status and new\.status = 'cancelled'::public\.order_status/i);
  assert.match(migration, /'monetary_refund_issued', false/i);
  assert.doesNotMatch(migration, /insert into public\.audit_logs[\s\S]*?order\.completed_cancellation/i);
  assert.match(migration, /revoke all on function public\.transition_order_status\(uuid, uuid, text\) from public, anon/i);
});

test("M6 cancellation adjusts completed count and safely reverses available loyalty points", () => {
  assert.match(lifecycle, /old\.status = 'completed' and v_customer_id is not null/i);
  assert.match(safety, /completed_orders_count = greatest\(0, completed_orders_count - 1\)/i);
  assert.match(safety, /least\(v_earned_points::bigint, greatest\(coalesce\(v_available_points, 0\), 0\)\)::integer/i);
  assert.match(safety, /on conflict \(tenant_id, order_id, entry_type\) do nothing/i);
});

test("M6 preserves lifetime spend without a monetary refund and avoids negative or zero-point reversals", () => {
  assert.match(safety, /retain it unless a separate refund is recorded/i);
  assert.doesNotMatch(safety, /set completed_orders_count = greatest\(0, completed_orders_count - 1\),\s*lifetime_spend_minor\s*=/i);
  assert.match(safety, /if v_points > 0 then/i);
  assert.match(safety, /'Reversão parcial: pontos disponíveis; pontos já utilizados preservados'/i);
});
