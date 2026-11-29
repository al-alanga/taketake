import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const audit = await readFile(new URL("../src/app/admin/auditoria/page.tsx", import.meta.url), "utf8");
const detail = await readFile(new URL("../src/app/admin/estabelecimentos/[tenantId]/page.tsx", import.meta.url), "utf8");
const directory = await readFile(new URL("../src/app/admin/estabelecimentos/page.tsx", import.meta.url), "utf8");

test("B7 audit viewer supports validated tenant UUID filtering and preserves it in pagination", () => {
  assert.match(audit, /tenant\?: string/);
  assert.match(audit, /const tenantId = \/\^\[0-9a-f\]/);
  assert.match(audit, /query\.eq\("tenant_id", tenantId\)/);
  assert.match(audit, /search\.set\("tenant", tenantId\)/);
});

test("B7 tenant detail has privileged access guard and scoped queries", () => {
  const roleCheck = detail.indexOf('from("platform_admins")');
  const serviceKey = detail.indexOf("process.env.SUPABASE_SERVICE_ROLE_KEY");
  const memberQuery = detail.indexOf('from("memberships")');
  const subscriptionQuery = detail.indexOf('from("tenant_subscriptions")');
  assert.ok(roleCheck > 0 && serviceKey > roleCheck && memberQuery > serviceKey && subscriptionQuery > memberQuery);
  assert.match(detail, /\.eq\("tenant_id", tenantId\)/);
  assert.match(directory, /\/admin\/estabelecimentos\/\$\{tenant\.id\}/);
});
