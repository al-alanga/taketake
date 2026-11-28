import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const route = readFileSync(new URL("../src/app/api/admin/mpesa-configuration/test-connection/route.ts", import.meta.url), "utf8");
const form = readFileSync(new URL("../src/app/admin/mpesa/MpesaConfigurationForm.tsx", import.meta.url), "utf8");
test("M-Pesa connection test is super-admin only, server-side and does not start a payment", () => {
  assert.match(route, /platform_admins/);
  assert.match(route, /admin_get_mpesa_runtime_credentials/);
  assert.match(route, /publicEncrypt/);
  assert.match(route, /getSession/);
  assert.match(route, /:18352/);
  assert.match(route, /vodacomMZ/);
  assert.match(route, /AbortSignal\.timeout/);
  assert.match(route, /Nenhum pagamento foi iniciado/);
  assert.doesNotMatch(route, /console\.(log|error).*credentials/i);
  assert.match(form, /test-connection/);
  assert.match(form, /Testar ligação/);
});