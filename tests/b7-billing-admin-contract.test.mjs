import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const plans = await readFile(new URL("../src/app/admin/planos/page.tsx", import.meta.url), "utf8");
const subscriptions = await readFile(new URL("../src/app/admin/subscricoes/page.tsx", import.meta.url), "utf8");
const migration = await readFile(new URL("../supabase/migrations/20261129120000_b7_subscription_plan_admin.sql", import.meta.url), "utf8");

test("B7 plan management validates inputs and verifies platform role before mutation", () => {
  assert.match(plans, /name\.length < 2/);
  assert.match(plans, /amount > 100000000/);
  assert.match(plans, /\[1,3,6,12\]\.includes\(interval\)/);
  const roleCheck = plans.indexOf('from("platform_admins")', plans.indexOf("async function updateSubscriptionPlanAction"));
  const rpc = plans.indexOf('rpc("admin_update_subscription_plan"');
  assert.ok(roleCheck >= 0 && rpc > roleCheck);
  assert.match(plans, /process\.env\.SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(migration, /revoke all on function public\.admin_update_subscription_plan\([\s\S]*?from public, anon/i);
  assert.match(migration, /grant execute on function public\.admin_update_subscription_plan\([\s\S]*?to authenticated/i);
});

test("B7 subscription directory filters supported statuses and paginates", () => {
  assert.match(subscriptions, /\["trialing", "active", "past_due", "cancelled", "expired"\]/);
  assert.match(subscriptions, /\.range\(\(page - 1\) \* 25, page \* 25 - 1\)/);
  assert.match(subscriptions, /if \(status\) query = query\.eq\("status", status\)/);
  assert.match(subscriptions, /SUPABASE_SERVICE_ROLE_KEY/);
  const roleCheck = subscriptions.indexOf('from("platform_admins")');
  const serviceKey = subscriptions.indexOf("process.env.SUPABASE_SERVICE_ROLE_KEY");
  assert.ok(roleCheck >= 0 && serviceKey > roleCheck);
});
