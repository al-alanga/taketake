import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const page = await readFile(new URL("../src/app/admin/estabelecimentos/[tenantId]/page.tsx", import.meta.url), "utf8");
const directory = await readFile(new URL("../src/app/admin/estabelecimentos/page.tsx", import.meta.url), "utf8");

test("B7 tenant detail authenticates and checks platform role before privileged queries", () => {
  const auth = page.indexOf('session.auth.getUser()');
  const role = page.indexOf('from("platform_admins")');
  const serviceKey = page.indexOf("process.env.SUPABASE_SERVICE_ROLE_KEY");
  const privilegedQuery = page.indexOf('from("tenants")');
  assert.ok(auth >= 0 && role > auth && serviceKey > role && privilegedQuery > serviceKey);
  assert.match(page, /tenantId/);
  assert.match(page, /memberships/);
  assert.match(page, /tenant_subscriptions/);
});

test("B7 tenant directory links each record to the detail page", () => {
  assert.match(directory, /href=\{\`\/admin\/estabelecimentos\/\$\{tenant\.id\}\`\}/);
});
