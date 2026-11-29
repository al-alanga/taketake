import test, { before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const required = [
  "M5_BASE_URL", "M5_SUPABASE_URL", "M5_SUPABASE_ANON_KEY",
  "M5_TENANT_A_ID", "M5_OWNER_A_EMAIL", "M5_OWNER_A_PASSWORD",
  "M5_TENANT_B_ID", "M5_OWNER_B_EMAIL", "M5_OWNER_B_PASSWORD",
  "M5_PLATFORM_ADMIN_EMAIL", "M5_PLATFORM_ADMIN_PASSWORD",
  "M5_MPESA_API_KEY", "M5_MPESA_PUBLIC_KEY", "M5_MPESA_SERVICE_PROVIDER_CODE", "M5_MPESA_API_ORIGIN",
];
for (const name of required) {
  if (!process.env[name]) throw new Error(`M5 release gate requires ${name}; use a disposable staging environment.`);
}
if (process.env.M5_DISPOSABLE_ENVIRONMENT !== "I_CONFIRM_DISPOSABLE") {
  throw new Error("Refusing M5 E2E: set M5_DISPOSABLE_ENVIRONMENT=I_CONFIRM_DISPOSABLE only for a disposable non-production Supabase project.");
}
const supabaseUrl = new URL(process.env.M5_SUPABASE_URL);
if (supabaseUrl.hostname.startsWith("actxchdqfecwxmpsdkao.")) {
  throw new Error("Refusing to create test billing records in the Tekateka production Supabase project.");
}
const baseUrl = new URL(process.env.M5_BASE_URL);
if (baseUrl.protocol !== "https:" && !(baseUrl.protocol === "http:" && ["localhost", "127.0.0.1"].includes(baseUrl.hostname))) throw new Error("M5_BASE_URL must use HTTPS, except for the local CI server.");
const projectRef = supabaseUrl.hostname.split(".")[0];
const anonKey = process.env.M5_SUPABASE_ANON_KEY;
const tenantA = process.env.M5_TENANT_A_ID;
const tenantB = process.env.M5_TENANT_B_ID;
const planCode = process.env.M5_PLAN_CODE || "commerce";
const method = process.env.M5_PAYMENT_METHOD || "mpesa_manual";

async function login(email, password) {
  const client = createClient(process.env.M5_SUPABASE_URL, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  assert.ifError(error);
  assert.ok(data.session?.access_token, "test account must receive an authenticated session");
  // @supabase/ssr's server cookie format. Keep the session in the test process only.
  const cookieValue = "base64-" + Buffer.from(JSON.stringify(data.session)).toString("base64url");
  return { cookie: `sb-${projectRef}-auth-token=${cookieValue}`, session: data.session, client };
}
async function api(cookie, path, init = {}) {
  return fetch(new URL(path, baseUrl), {
    ...init,
    headers: {
      cookie,
      ...(init.body ? { "content-type": "application/json" } : {}),
      ...(init.headers || {}),
    },
    cache: "no-store",
  });
}
let ownerA, ownerB, admin;
let paymentId;
let proofPath;
const idempotencyKey = `m5-e2e-${randomUUID()}`;

before(async () => {
  ownerA = await login(process.env.M5_OWNER_A_EMAIL, process.env.M5_OWNER_A_PASSWORD);
  ownerB = await login(process.env.M5_OWNER_B_EMAIL, process.env.M5_OWNER_B_PASSWORD);
  admin = await login(process.env.M5_PLATFORM_ADMIN_EMAIL, process.env.M5_PLATFORM_ADMIN_PASSWORD);
  const configure = await api(admin.cookie, "/api/admin/mpesa-configuration", {
    method: "PUT",
    body: JSON.stringify({
      environment: "sandbox",
      serviceProviderCode: process.env.M5_MPESA_SERVICE_PROVIDER_CODE,
      apiHost: "api.sandbox.vm.co.mz",
      apiOrigin: process.env.M5_MPESA_API_ORIGIN,
      apiKey: process.env.M5_MPESA_API_KEY,
      publicKey: process.env.M5_MPESA_PUBLIC_KEY,
      enabled: true,
    }),
  });
  assert.equal(configure.status, 200, await configure.text());
  const saved = await configure.json();
  assert.equal(saved.environment, "sandbox");
  assert.equal(saved.enabled, true);
  assert.equal(saved.configured, true);
});

test("M5 cross-tenant isolation denies owner A proof upload for tenant B", async () => {
  const response = await api(ownerA.cookie, "/api/billing/proofs/upload-url", {
    method: "POST", body: JSON.stringify({ tenantId: tenantB, contentType: "application/pdf", size: 128 }),
  });
  assert.equal(response.status, 403, await response.text());
});

test("M5 authenticated payment submission, private proof upload and idempotent retry work end-to-end", async () => {
  const uploadUrlResponse = await api(ownerA.cookie, "/api/billing/proofs/upload-url", {
    method: "POST", body: JSON.stringify({ tenantId: tenantA, contentType: "application/pdf", size: 128 }),
  });
  assert.equal(uploadUrlResponse.status, 200, await uploadUrlResponse.text());
  const uploadInfo = await uploadUrlResponse.json();
  assert.ok(uploadInfo.path && uploadInfo.token, "signed upload URL must include path and token");
  proofPath = uploadInfo.path;
  const uploaded = await ownerA.client.storage.from("billing-proofs").uploadToSignedUrl(
    proofPath, uploadInfo.token, new Blob(["M5 disposable integration fixture"], { type: "application/pdf" }),
    { contentType: "application/pdf", upsert: false },
  );
  assert.ifError(uploaded.error);

  const payload = { tenantId: tenantA, planCode, method, proofStoragePath: proofPath, idempotencyKey };
  const first = await api(ownerA.cookie, "/api/billing/payments", { method: "POST", body: JSON.stringify(payload) });
  assert.equal(first.status, 200, await first.text());
  const firstBody = await first.json();
  assert.ok(firstBody.paymentId);
  assert.equal(firstBody.status, "submitted");
  assert.equal(firstBody.currency, "MZN");
  paymentId = firstBody.paymentId;

  const retry = await api(ownerA.cookie, "/api/billing/payments", { method: "POST", body: JSON.stringify(payload) });
  assert.equal(retry.status, 200, await retry.text());
  const retryBody = await retry.json();
  assert.equal(retryBody.paymentId, firstBody.paymentId, "retry must return the original payment");
  assert.equal(retryBody.status, firstBody.status);
});

test("M5 non-admin cannot review a tenant payment", async () => {
  assert.ok(paymentId, "payment submission test must create the isolated fixture first");
  const response = await api(ownerB.cookie, `/api/billing/payments/${paymentId}/review`, {
    method: "POST", body: JSON.stringify({ decision: "confirmed" }),
  });
  assert.equal(response.status, 403, await response.text());
});

test("M5 owner B cannot read owner A's payment history", async () => {
  const response = await api(ownerB.cookie, "/api/billing/payments/mine");
  assert.equal(response.status, 200, await response.text());
  const body = await response.json();
  assert.ok(Array.isArray(body.payments));
  assert.ok(body.payments.every((payment) => payment.id !== paymentId), "tenant B response must not contain tenant A payment IDs");
});

test("M5 Super Admin can review a submitted payment exactly once and activate the subscription", async () => {
  assert.ok(paymentId, "payment submission test must create the isolated fixture first");
  const decision = await api(admin.cookie, `/api/billing/payments/${paymentId}/review`, {
    method: "POST", body: JSON.stringify({ decision: "confirmed" }),
  });
  assert.equal(decision.status, 200, await decision.text());
  const retry = await api(admin.cookie, `/api/billing/payments/${paymentId}/review`, {
    method: "POST", body: JSON.stringify({ decision: "confirmed" }),
  });
  assert.equal(retry.status, 409, "reviewing an already reviewed payment must conflict");
  const history = await api(ownerA.cookie, "/api/billing/payments/mine");
  assert.equal(history.status, 200, await history.text());
  const historyBody = await history.json();
  assert.ok(historyBody.subscriptions.some((subscription) => subscription.status === "active" && subscription.plan_code === planCode), "confirmed payment must activate the requested plan");
});

test("M5 Sandbox connection succeeds without initiating a payment", async () => {
  const response = await api(admin.cookie, "/api/admin/mpesa-configuration/test-connection", { method: "POST" });
  const body = await response.json();
  assert.equal(response.status, 200, JSON.stringify(body));
  assert.equal(body.success, true);
  assert.match(body.message, /Nenhum pagamento foi iniciado/);
  assert.equal(body.environment, "sandbox");
});
