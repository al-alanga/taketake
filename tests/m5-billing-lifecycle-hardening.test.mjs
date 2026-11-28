import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../supabase/migrations/20261128203000_m5_defer_subscription_changes_until_payment_confirmation.sql", import.meta.url), "utf8");

test("pending payment captures requested plan without mutating an existing subscription", () => {
  assert.match(migration, /requested_plan_code text references public\.subscription_plans/i);
  assert.match(migration, /requested_interval_months smallint/i);
  assert.match(migration, /requested_plan_code, requested_interval_months\)/i);
  assert.match(migration, /pg_advisory_xact_lock/i);
  const submit = migration.slice(migration.indexOf("create or replace function public.submit_billing_payment"), migration.indexOf("create or replace function public.review_billing_payment"));
  assert.doesNotMatch(submit, /update public\.tenant_subscriptions set plan_code/i);
  assert.match(submit, /requested_plan_code, requested_interval_months/i);
});

test("subscription plan changes only after confirmed payment and old active subscriptions are ended", () => {
  const review = migration.slice(migration.indexOf("create or replace function public.review_billing_payment"));
  assert.match(review, /if p_decision = 'confirmed'/i);
  assert.match(review, /status = 'expired'[\s\S]*status = 'active'/i);
  assert.match(review, /plan_code = coalesce\(v_payment\.requested_plan_code, plan_code\)/i);
  assert.match(review, /billing\.payment_reviewed/i);
  assert.match(migration, /revoke all on function public\.review_billing_payment[\s\S]*from public, anon, authenticated/i);
});
