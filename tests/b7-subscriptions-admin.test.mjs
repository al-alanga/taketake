import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const page = await readFile(new URL("../src/app/admin/subscricoes/page.tsx", import.meta.url), "utf8");
const home = await readFile(new URL("../src/app/admin/page.tsx", import.meta.url), "utf8");

test("B7 subscriptions directory authorizes before creating a privileged client", () => {
  const roleCheck = page.indexOf('from("platform_admins")');
  const serviceKey = page.indexOf("process.env.SUPABASE_SERVICE_ROLE_KEY");
  assert.ok(roleCheck >= 0 && serviceKey > roleCheck);
  assert.match(page, /\.range\(\(page - 1\) \* 25, page \* 25 - 1\)/);
  assert.match(page, /tenant_subscriptions/);
  assert.match(page, /subscription_plans/);
});

test("B7 subscription overview does not claim unconfirmed payments as revenue", () => {
  assert.match(page, /apenas de leitura/);
  assert.match(page, /não são tratados como receita/);
  assert.match(page, /past_due/);
  assert.match(home, /href="\/admin\/estabelecimentos"/);
});
