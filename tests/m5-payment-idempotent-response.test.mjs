import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const route=readFileSync(new URL("../src/app/api/billing/payments/route.ts",import.meta.url),"utf8");
test("idempotent payment submission returns persisted status instead of assuming submitted",()=>{
 assert.match(route,/select\("id,status,amount_minor,currency"\)/);
 assert.match(route,/\.eq\("id", paymentId\)[\s\S]*\.eq\("tenant_id", tenantId\)/);
 assert.match(route,/status: savedPayment\.status/);
 assert.doesNotMatch(route,/status: "submitted" \}, \{ status: 201 \}/);
});
