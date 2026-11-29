import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(
  new URL("../supabase/migrations/20261129100000_b7_platform_tenant_lifecycle.sql", import.meta.url),
  "utf8",
);
const page = await readFile(
  new URL("../src/app/admin/estabelecimentos/page.tsx", import.meta.url),
  "utf8",
);
const actions = await readFile(
  new URL("../src/app/admin/estabelecimentos/actions.ts", import.meta.url),
  "utf8",
);
const adminHome = await readFile(
  new URL("../src/app/admin/page.tsx", import.meta.url),
  "utf8",
);

test("B7 tenant status changes require a signed-in platform administrator", () => {
  assert.match(migration, /if v_actor is null then[\s\S]*?authentication_required[\s\S]*?42501/i);
  assert.match(migration, /from public\.platform_admins pa where pa\.user_id = v_actor/i);
  assert.match(migration, /platform_admin_required/);
  assert.match(migration, /revoke all on function public\.admin_set_tenant_status\(uuid, public\.tenant_status\) from public, anon/i);
  assert.match(migration, /grant execute on function public\.admin_set_tenant_status\(uuid, public\.tenant_status\) to authenticated/i);
});

test("B7 state changes are atomic, idempotent, and audited", () => {
  assert.match(migration, /for update/i);
  assert.match(migration, /if v_old_status = p_status then[\s\S]*?changed', false/i);
  assert.match(migration, /update public\.tenants[\s\S]*?insert into public\.audit_logs/i);
  assert.match(migration, /platform\.tenant_status_changed/);
  assert.match(migration, /previous_status/);
  assert.match(migration, /new_status/);
});

test("B7 admin directory checks platform role before using the service key", () => {
  const roleCheck = page.indexOf('from("platform_admins")');
  const serviceKey = page.indexOf("process.env.SUPABASE_SERVICE_ROLE_KEY");
  assert.ok(roleCheck >= 0 && serviceKey > roleCheck, "role validation must precede service-role client creation");
  assert.match(page, /\.range\(from, from \+ 24\)/);
  assert.match(page, /name\.ilike/);
  assert.match(page, /statusFilter/);
  assert.doesNotMatch(page, /NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY/);
});

test("B7 mutation validates status and rechecks the platform role server-side", () => {
  assert.match(actions, /allowedStatuses\.has\(status\)/);
  assert.match(actions, /from\("platform_admins"\)/);
  assert.match(actions, /rpc\("admin_set_tenant_status"/);
  assert.match(adminHome, /href="\/admin\/estabelecimentos"/);
});
