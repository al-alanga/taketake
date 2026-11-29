import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const page = await readFile(new URL("../src/app/admin/planos/page.tsx", import.meta.url), "utf8");
const migration = await readFile(new URL("../supabase/migrations/20261129120000_b7_subscription_plan_admin.sql", import.meta.url), "utf8");

test("B7 plan management is platform-admin-only and uses an audited RPC", () => {
  const roleCheck = page.indexOf('from("platform_admins")');
  const serviceKey = page.indexOf("process.env.SUPABASE_SERVICE_ROLE_KEY");
  assert.ok(roleCheck >= 0 && serviceKey > roleCheck);
  assert.match(page, /rpc\("admin_update_subscription_plan"/);
  assert.match(migration, /platform\.subscription_plan_updated/);
  assert.match(migration, /previous_amount_minor/);
  assert.match(migration, /new_amount_minor/);
  assert.match(migration, /revoke all on function public\.admin_update_subscription_plan/);
});

test("B7 plan editing preserves the plan code and existing feature definitions", () => {
  assert.match(page, /Código fixo/);
  assert.doesNotMatch(page, /name="features"/);
  assert.match(page, /p_interval_months/);
  assert.match(page, /is_active/);
});
