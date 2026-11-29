import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const api=readFileSync(new URL("../src/app/api/admin/billing-payments/route.ts",import.meta.url),"utf8");
const page=readFileSync(new URL("../src/app/admin/billing/page.tsx",import.meta.url),"utf8");
const client=readFileSync(new URL("../src/app/admin/billing/BillingPaymentsAdmin.tsx",import.meta.url),"utf8");
const proof=readFileSync(new URL("../src/app/api/admin/billing-payments/[id]/proof/route.ts",import.meta.url),"utf8");
test("billing review dashboard is super-admin protected and returns no-store limited data",()=>{assert.match(api,/platform_admins/);assert.match(api,/limit\(100\)/);assert.match(api,/Cache-Control/);assert.match(page,/platform_admins/);assert.match(client,/review/);assert.doesNotMatch(client,/mpesa_api|automated M-Pesa/i);});
test("payment proof access requires platform admin and uses a short-lived signed URL",()=>{assert.match(proof,/platform_admins/);assert.match(proof,/createSignedUrl\(payment\.proof_storage_path, 60\)/);assert.match(proof,/Cache-Control/);});
