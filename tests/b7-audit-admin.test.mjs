import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const page = await readFile(new URL("../src/app/admin/auditoria/page.tsx", import.meta.url), "utf8");
const home = await readFile(new URL("../src/app/admin/page.tsx", import.meta.url), "utf8");

test("B7 audit viewer requires platform admin before privileged access", () => {
  const roleCheck = page.indexOf('from("platform_admins")');
  const serviceKey = page.indexOf("process.env.SUPABASE_SERVICE_ROLE_KEY");
  assert.ok(roleCheck >= 0 && serviceKey > roleCheck);
  assert.match(page, /\.range\(\(page - 1\) \* 50, page \* 50 - 1\)/);
  assert.match(page, /order\("created_at", \{ ascending: false \}\)/);
});

test("B7 audit viewer filters sensitive metadata and is linked from admin home", () => {
  assert.match(page, /password\|secret\|token\|credential\|authorization\|phone\|email\|address\|proof\|key/i);
  assert.match(page, /\/admin\/auditoria/);
  assert.match(home, /const adminLinks = \[/);
  assert.match(home, /href: "\/admin\/auditoria"/);
  assert.match(home, /href: "\/admin\/planos"/);
  assert.match(home, /href: "\/admin\/subscricoes"/);
});
