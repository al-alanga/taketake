import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const api=readFileSync(new URL("../src/app/api/billing/payments/mine/route.ts",import.meta.url),"utf8");
const page=readFileSync(new URL("../src/app/painel/faturacao/page.tsx",import.meta.url),"utf8");
const client=readFileSync(new URL("../src/app/painel/faturacao/BillingHistory.tsx",import.meta.url),"utf8");
test("merchant billing history requires an owner/manager membership and filters by tenant",()=>{assert.match(api,/auth\.getUser/);assert.match(api,/memberships/);assert.match(api,/\["owner", "manager"\]/);assert.match(api,/eq\("tenant_id",membership\.tenant_id\)/);assert.match(api,/Cache-Control/);assert.match(page,/memberships/);assert.match(client,/history|Histórico/i);});
