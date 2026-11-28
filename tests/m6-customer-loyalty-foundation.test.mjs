import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../supabase/migrations/20261128230000_m6_customer_loyalty_promotion_foundation.sql", import.meta.url), "utf8");

test("M6 customer, promotion and loyalty data is tenant-scoped with RLS", () => {
  for (const table of ["customers", "promotions", "promotion_redemptions", "loyalty_points_ledger"]) {
    assert.match(migration, new RegExp(`create table if not exists public\\.${table}\\b`, "i"));
    assert.match(migration, new RegExp(`alter table public\\.${table} enable row level security`, "i"));
  }
  assert.match(migration, /unique \(tenant_id, phone_normalized\)/i);
  assert.match(migration, /foreign key \(tenant_id, customer_id\) references public\.customers\(tenant_id, id\)/i);
  assert.match(migration, /foreign key \(tenant_id, promotion_id\) references public\.promotions\(tenant_id, id\)/i);
  assert.match(migration, /revoke insert, update, delete on public\.loyalty_points_ledger from public, anon, authenticated/i);
});

test("M6 financial constraints prevent negative discount and incorrect order totals", () => {
  assert.match(migration, /total_minor = subtotal_minor \+ delivery_fee_minor - discount_minor/i);
  assert.match(migration, /discount_minor <= subtotal_minor/i);
  assert.match(migration, /discount_value between 1 and 100/i);
  assert.match(migration, /maximum_discount_minor is null or maximum_discount_minor > 0/i);
});

test("M6 customer profiles are server-synchronised and loyalty entries are idempotent", () => {
  assert.match(migration, /on conflict \(tenant_id, phone_normalized\) do update set/i);
  assert.match(migration, /after insert on public\.orders[\s\S]*execute function public\.sync_customer_profile_from_order/i);
  assert.match(migration, /unique \(tenant_id, order_id, entry_type\)/i);
  assert.match(migration, /on conflict \(tenant_id, order_id, entry_type\) do nothing/i);
  assert.match(migration, /floor\(greatest\(new\.total_minor, 0\)::numeric \/ 10000\)::integer/i);
});

test("M6 promotion and loyalty records cannot be written directly by browser roles", () => {
  for (const table of ["customers", "promotion_redemptions", "loyalty_points_ledger"]) {
    assert.match(migration, new RegExp(`revoke insert, update, delete on public\\.${table} from public, anon, authenticated`, "i"));
  }
  assert.match(migration, /for all to authenticated[\s\S]*?public\.has_tenant_role\(tenant_id, array\['owner','manager'\]/i);
});
