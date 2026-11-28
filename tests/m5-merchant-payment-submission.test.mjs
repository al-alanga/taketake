import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const route=readFileSync(new URL("../src/app/api/billing/plans/route.ts",import.meta.url),"utf8");
const page=readFileSync(new URL("../src/app/painel/faturacao/page.tsx",import.meta.url),"utf8");
const form=readFileSync(new URL("../src/app/painel/faturacao/BillingPaymentForm.tsx",import.meta.url),"utf8");
test("merchant payment submission is available from billing and exposes only active plans to authorized tenant roles",()=>{
 assert.match(route,/auth\.getUser/);assert.match(route,/\["owner", "manager"\]/);assert.match(route,/eq\("is_active", true\)/);
 assert.match(page,/BillingPaymentForm/);assert.match(form,/uploadToSignedUrl/);assert.match(form,/\/api\/billing\/payments/);
 assert.match(form,/10\s*\*\s*1024\s*\*\s*1024/);assert.match(form,/idempotencyKey/);
});
