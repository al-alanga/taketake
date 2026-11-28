import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../supabase/migrations/20261128183000_m5_billing_foundation.sql", import.meta.url), "utf8");

test("M5 billing tables are RLS-enabled and server-mediated", () => {
  for (const table of ["subscription_plans", "tenant_subscriptions", "billing_payments", "billing_webhook_events"]) {
    assert.ok(migration.includes(`alter table public.${table} enable row level security`));
    assert.ok(migration.includes(`revoke all on table public.${table} from public, anon, authenticated`));
    assert.ok(migration.includes(`grant all on table public.${table} to service_role`));
  }
});

test("M5 prevents cross-tenant subscription references and duplicate provider events", () => {
  assert.match(migration, /foreign key \(tenant_id, subscription_id\)[\s\S]*references public\.tenant_subscriptions\(tenant_id, id\)/i);
  assert.match(migration, /unique \(provider, provider_event_id\)/i);
  assert.match(migration, /idempotency_key text not null unique/i);
});

test("M5 requires verified webhook processing and private proof references", () => {
  assert.match(migration, /check \(status <> 'processed' or \(signature_verified and processed_at is not null\)\)/i);
  assert.match(migration, /proof_storage_path text/i);
  assert.match(migration, /check \(\(method not in \('mpesa_manual', 'emola_manual', 'bank_transfer'\)\) or status <> 'submitted' or proof_storage_path is not null\)/i);
  assert.match(migration, /on conflict \(code\) do nothing/i);
});
