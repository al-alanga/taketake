import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../supabase/migrations/20261128234000_m6_post_completion_cancellation_audit.sql", import.meta.url), "utf8");
const lifecycle = readFileSync(new URL("../supabase/migrations/20261128232000_m6_customer_aggregate_lifecycle.sql", import.meta.url), "utf8");

test("M6 permits post-completion cancellation only as an owner/manager financial correction", () => {
  assert.match(migration, /v_current_status = 'completed'::public\.order_status[\s\S]*?v_next_status = 'cancelled'::public\.order_status/i);
  assert.match(migration, /v_role not in \('owner'::public\.member_role, 'manager'::public\.member_role\)/i);
  assert.match(migration, /elsif not \([\s\S]*?v_current_status = 'ready'::public\.order_status[\s\S]*?v_next_status in \('completed'::public\.order_status, 'cancelled'::public\.order_status\)/i);
  assert.match(migration, /where o\.id = p_order_id and o\.tenant_id = p_tenant_id/i);
  assert.match(migration, /for update/i);
});

test("M6 post-completion cancellation is audited atomically", () => {
  assert.match(migration, /insert into public\.audit_logs/i);
  assert.match(migration, /'order\.completed_cancellation'/i);
  assert.match(migration, /'previous_status'[\s\S]*?'next_status'[\s\S]*?'loyalty_reversal_triggered', true/i);
  assert.match(migration, /grant execute on function public\.transition_order_status\(uuid, uuid, text\) to authenticated/i);
  assert.match(migration, /revoke all on function public\.transition_order_status\(uuid, uuid, text\) from public, anon/i);
});

test("M6 cancellation trigger reverses earned points and customer aggregates exactly once", () => {
  assert.match(lifecycle, /old\.status = 'completed' and v_customer_id is not null/i);
  assert.match(lifecycle, /completed_orders_count = greatest\(0, completed_orders_count - 1\)/i);
  assert.match(lifecycle, /lifetime_spend_minor = greatest\(0, lifetime_spend_minor - greatest\(old\.total_minor, 0\)\)/i);
  assert.match(lifecycle, /'reversal', -l\.points_delta/i);
  assert.match(lifecycle, /on conflict \(tenant_id, order_id, entry_type\) do nothing/i);
});
