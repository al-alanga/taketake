import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";

const env = {
  url: process.env.NEXT_PUBLIC_SUPABASE_URL,
  anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  tenantAId: process.env.M4_TENANT_A_ID,
  tenantBId: process.env.M4_TENANT_B_ID,
  tenantAEmail: process.env.M4_TENANT_A_EMAIL,
  tenantAPassword: process.env.M4_TENANT_A_PASSWORD,
  tenantBEmail: process.env.M4_TENANT_B_EMAIL,
  tenantBPassword: process.env.M4_TENANT_B_PASSWORD,
};

const missing = Object.entries(env).filter(([, value]) => !value).map(([key]) => key);

test("B6 authenticated analytics API: tenant scope and date limit", {
  skip: missing.length ? `Missing integration secrets: ${missing.join(", ")}` : false,
}, async (t) => {
  const makeClient = () => createClient(env.url, env.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const signIn = async (email, password) => {
    const client = makeClient();
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    assert.ifError(error);
    assert.ok(data.user, "Expected an authenticated test user");
    return client;
  };

  const [tenantA, tenantB] = await Promise.all([
    signIn(env.tenantAEmail, env.tenantAPassword),
    signIn(env.tenantBEmail, env.tenantBPassword),
  ]);
  t.after(async () => {
    await Promise.all([tenantA.auth.signOut(), tenantB.auth.signOut()]);
  });

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Maputo", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
  const startDate = new Date(`${today}T00:00:00.000Z`);
  startDate.setUTCDate(startDate.getUTCDate() - 6);
  const from = startDate.toISOString().slice(0, 10);

  await t.test("each owner can read its own analytics", async () => {
    for (const [client, tenantId] of [[tenantA, env.tenantAId], [tenantB, env.tenantBId]]) {
      const { data, error } = await client.rpc("get_tenant_analytics", {
        p_tenant_id: tenantId, p_from: from, p_to: today,
      });
      assert.ifError(error);
      assert.ok(data?.summary, "Expected summary in analytics response");
      assert.ok(Array.isArray(data?.daily), "Expected daily analytics series");
      assert.equal(data.from, from);
      assert.equal(data.to, today);
    }
  });

  await t.test("cross-tenant analytics requests are denied", async () => {
    const [aToB, bToA] = await Promise.all([
      tenantA.rpc("get_tenant_analytics", {
        p_tenant_id: env.tenantBId, p_from: from, p_to: today,
      }),
      tenantB.rpc("get_tenant_analytics", {
        p_tenant_id: env.tenantAId, p_from: from, p_to: today,
      }),
    ]);
    assert.ok(aToB.error, "Tenant A must not read Tenant B analytics");
    assert.equal(aToB.error.code, "42501");
    assert.ok(bToA.error, "Tenant B must not read Tenant A analytics");
    assert.equal(bToA.error.code, "42501");
  });

  await t.test("periods exceeding 366 days are rejected", async () => {
    const { error } = await tenantA.rpc("get_tenant_analytics", {
      p_tenant_id: env.tenantAId, p_from: "2020-01-01", p_to: "2021-02-05",
    });
    assert.ok(error, "Expected overlong analytics period to be rejected");
    assert.equal(error.code, "22023");
  });
});
