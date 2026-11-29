import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const [loyaltyMigration, lifecycleMigration, auditFixture] = await Promise.all([
  read("../supabase/migrations/20261128235000_m6_loyalty_balance_and_spend_safety.sql"),
  read("../supabase/migrations/20261128234000_m6_post_completion_cancellation_audit.sql"),
  read("./sql/m6-loyalty-transactional.sql"),
]);

test("M6 loyalty reversal locks the tenant-scoped customer aggregate before calculating available points", () => {
  assert.match(loyaltyMigration, /where c\.tenant_id = new\.tenant_id and c\.id = v_customer_id[\s\S]*?for update/i);
  assert.match(loyaltyMigration, /least\(v_earned_points::bigint, greatest\(coalesce\(v_available_points, 0\), 0\)\)/i);
  assert.match(loyaltyMigration, /on conflict \(tenant_id, order_id, entry_type\) do nothing/i);
  assert.match(loyaltyMigration, /if v_points > 0 then[\s\S]*?entry_type,[\s\S]*?'reversal'/i);
});

test("M6 post-completion correction is role-gated, tenant-scoped and audited without implying a refund", () => {
  assert.match(lifecycleMigration, /where m\.tenant_id = p_tenant_id and m\.user_id = auth\.uid\(\)/i);
  assert.match(lifecycleMigration, /v_role not in \('owner'::public\.member_role, 'manager'::public\.member_role\)/i);
  assert.match(lifecycleMigration, /where o\.id = p_order_id and o\.tenant_id = p_tenant_id for update/i);
  assert.match(lifecycleMigration, /'post_completion_correction',[\s\S]*?'monetary_refund_issued', false/i);
  assert.match(lifecycleMigration, /revoke all on function public\.transition_order_status\(uuid, uuid, text\) from public, anon/i);
});

test("M6 disposable SQL scenarios assert partial/full/zero reversal, retained lifetime spend and tenant isolation", () => {
  assert.match(auditFixture, /partial reversal expected -1/i);
  assert.match(auditFixture, /full reversal expected -3/i);
  assert.match(auditFixture, /zero-available scenario must not create a reversal row/i);
  assert.match(auditFixture, /lifetime spend must remain 25000 without refund/i);
  assert.match(auditFixture, /bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/);
  assert.match(auditFixture, /M6 and B6 transactional scenarios passed/);
});
