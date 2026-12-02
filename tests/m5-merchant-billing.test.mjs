import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const api = readFileSync(new URL("../src/app/api/billing/payments/mine/route.ts", import.meta.url), "utf8");
const page = readFileSync(new URL("../src/app/painel/faturacao/page.tsx", import.meta.url), "utf8");
const client = readFileSync(new URL("../src/app/painel/faturacao/BillingHistory.tsx", import.meta.url), "utf8");

test("merchant billing history requires an owner/manager membership and filters every query by the authorized tenant", () => {
  assert.match(api, /auth\.getUser/);
  assert.match(api, /from\(["']memberships["']\)/);
  assert.match(api, /eq\(["']user_id["'],\s*user\.id\)/);
  assert.match(api, /eq\(["']tenant_id["'],\s*tenantId\)/);
  assert.match(api, /in\(["']role["'],\s*\["owner",\s*"manager"\]\)/);
  assert.ok((api.match(/\.eq\(["']tenant_id["'],\s*tenantId\)/g) ?? []).length >= 3,
    "membership, payment history and subscription history must all be tenant-scoped");
  assert.match(api, /Cache-Control/);
  assert.match(api, /no-store/);
  assert.match(page, /memberships/);
  assert.match(client, /history|Histórico/i);
});
