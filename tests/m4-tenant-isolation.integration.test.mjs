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

const missing = Object.entries(env)
  .filter(([, value]) => !value)
  .map(([key]) => key);

// Never let CI report a green run while the authenticated two-tenant suite is
// silently skipped. Local runs remain opt-in, but CI must be configured before
// the M4 isolation gate can pass.
if (process.env.M4_REQUIRE_INTEGRATION_CONFIG === "true" && missing.length > 0) {
  test("M4 authenticated tenant isolation CI configuration", () => {
    assert.fail(
      `CI is missing required M4 integration configuration: ${missing.join(", ")}. Configure dedicated test users, tenant fixtures, and the public Supabase URL/key as GitHub Actions variables/secrets.`,
    );
  });
}

const integration = test;
integration("M4 authenticated tenant isolation (opt-in integration)", {
  skip: missing.length
    ? `Configure dedicated test credentials and tenant IDs: ${missing.join(", ")}`
    : false,
}, async (t) => {
  const makeClient = () =>
    createClient(env.url, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: true },
    });

  const signIn = async (email, password) => {
    const client = makeClient();
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    assert.ifError(error);
    assert.ok(data.user, `Expected authenticated user for ${email}`);
    return client;
  };

  const [tenantA, tenantB] = await Promise.all([
    signIn(env.tenantAEmail, env.tenantAPassword),
    signIn(env.tenantBEmail, env.tenantBPassword),
  ]);

  await t.test("anonymous storefront visibility respects production eligibility", async () => {
    const publicClient = makeClient();
    const { data: tenant, error: tenantError } = await publicClient
      .from("tenants")
      .select("status, brand")
      .eq("id", env.tenantBId)
      .maybeSingle();
    assert.ifError(tenantError);

    const { data: publicProducts, error: productsError } = await publicClient
      .from("products")
      .select("tenant_id, status")
      .eq("tenant_id", env.tenantBId)
      .eq("status", "published");
    assert.ifError(productsError);

    // A hidden tenant is expected for a fixture marked non-production. In that
    // case its catalogue must also remain invisible to anonymous visitors.
    if (!tenant) {
      assert.equal(
        publicProducts?.length ?? 0,
        0,
        "A tenant hidden from storefront queries must not expose published products",
      );
      return;
    }

    const brand = tenant.brand && typeof tenant.brand === "object" ? tenant.brand : {};
    if (tenant.status === "trial" || tenant.status === "active") {
      if (brand.non_production === true || brand.non_production === "true") {
        assert.equal(
          publicProducts?.length ?? 0,
          0,
          "Non-production tenants must not expose published products to anonymous visitors",
        );
      } else {
        assert.ok(
          publicProducts?.length > 0,
          "Eligible active storefront fixtures must expose their published catalog",
        );
        assert.ok(publicProducts.every((row) => row.tenant_id === env.tenantBId && row.status === "published"));
      }
    } else {
      assert.equal(
        publicProducts?.length ?? 0,
        0,
        "Suspended or closed tenants must not expose published products to anonymous visitors",
      );
    }
  });

  t.after(async () => {
    await Promise.all([tenantA.auth.signOut(), tenantB.auth.signOut()]);
  });

  const checkIsolation = async (client, ownTenantId, otherTenantId, label) => {
    const ownMembership = await client
      .from("memberships")
      .select("tenant_id, role")
      .eq("tenant_id", ownTenantId);
    assert.ifError(ownMembership.error);
    assert.ok(ownMembership.data.length > 0, `${label} must have membership in its own tenant`);
    assert.ok(ownMembership.data.every((row) => row.tenant_id === ownTenantId));

    const foreignMembership = await client
      .from("memberships")
      .select("tenant_id")
      .eq("tenant_id", otherTenantId);
    assert.ifError(foreignMembership.error);
    assert.equal(foreignMembership.data.length, 0, `${label} must not read foreign memberships`);

    for (const table of ["orders", "products", "categories"]) {
      const ownRows = await client.from(table).select("tenant_id").eq("tenant_id", ownTenantId);
      assert.ifError(ownRows.error);
      assert.ok(ownRows.data.length > 0, label + " needs a dedicated " + table + " fixture to prove isolation");
      assert.ok(
        ownRows.data.every((row) => row.tenant_id === ownTenantId),
        `${label} received a foreign tenant row from ${table}`,
      );

      const foreignRows = await client.from(table).select("tenant_id").eq("tenant_id", otherTenantId);
      assert.ifError(foreignRows.error);
      assert.equal(foreignRows.data.length, 0, `${label} must not read foreign ${table}`);
    }
  };

  await checkIsolation(tenantA, env.tenantAId, env.tenantBId, "Tenant A user");
  await checkIsolation(tenantB, env.tenantBId, env.tenantAId, "Tenant B user");

  await t.test("billing history and subscription records are not directly readable by tenant sessions", async () => {
    for (const client of [tenantA, tenantB]) {
      for (const table of ["billing_payments", "tenant_subscriptions"]) {
        const result = await client.from(table).select("tenant_id").limit(1);
        assert.ok(
          result.error,
          `Authenticated sessions must not directly read platform-managed ${table}`,
        );
        assert.equal(result.error.code, "42501");
      }
    }
  });

  await t.test("tenant sessions cannot invoke platform billing submission or review RPCs", async () => {
    const { data: sessionData, error: sessionError } = await tenantA.auth.getSession();
    assert.ifError(sessionError);
    const userId = sessionData.session?.user?.id;
    assert.ok(userId, "Tenant A must have an authenticated user id");

    const submission = await tenantA.rpc("submit_billing_payment", {
      p_tenant_id: env.tenantBId,
      p_plan_code: "m4-forbidden-test-plan",
      p_method: "bank_transfer",
      p_idempotency_key: "m4-forbidden-billing-rpc-attempt",
      p_proof_storage_path: null,
      p_submitted_by: userId,
    });
    assert.ok(submission.error, "Tenant owner must not invoke the privileged billing submission RPC");
    assert.equal(submission.error.code, "42501");

    const review = await tenantA.rpc("review_billing_payment", {
      p_payment_id: "00000000-0000-4000-8000-000000000001",
      p_decision: "rejected",
      p_failure_code: "m4_forbidden_test",
      p_reviewed_by: userId,
    });
    assert.ok(review.error, "Tenant owner must not invoke the platform billing review RPC");
    assert.equal(review.error.code, "42501");
  });

  await t.test("promotion reads remain tenant-scoped and foreign promotion writes are denied", async () => {
    for (const [client, ownTenantId, otherTenantId, label] of [
      [tenantA, env.tenantAId, env.tenantBId, "Tenant A"],
      [tenantB, env.tenantBId, env.tenantAId, "Tenant B"],
    ]) {
      const ownPromotions = await client
        .from("promotions")
        .select("id, tenant_id")
        .eq("tenant_id", ownTenantId);
      assert.ifError(ownPromotions.error);
      assert.ok(
        ownPromotions.data.every((row) => row.tenant_id === ownTenantId),
        `${label} must only read promotions belonging to its tenant`,
      );

      const foreignPromotions = await client
        .from("promotions")
        .select("id, tenant_id")
        .eq("tenant_id", otherTenantId);
      assert.ifError(foreignPromotions.error);
      assert.equal(foreignPromotions.data.length, 0, `${label} must not read foreign promotions`);

      const attempt = await client
        .from("promotions")
        .insert({
          tenant_id: otherTenantId,
          code: "M4-CROSS-TENANT-DENIED",
          name: "M4 isolation test",
          description: "Must be rejected by tenant authorization",
          discount_type: "fixed",
          discount_value: 100,
          minimum_subtotal_minor: 0,
          starts_at: new Date().toISOString(),
          usage_count: 0,
          per_customer_limit: 1,
          is_active: false,
        })
        .select("id");
      if (attempt.error) {
        assert.equal(attempt.error.code, "42501");
      } else {
        assert.equal(attempt.data?.length ?? 0, 0, `${label} must not create a promotion for another tenant`);
      }

      const after = await client
        .from("promotions")
        .select("id")
        .eq("tenant_id", otherTenantId)
        .eq("code", "M4-CROSS-TENANT-DENIED");
      assert.ifError(after.error);
      assert.equal(after.data.length, 0, "Cross-tenant promotion attempt must leave no persisted row");
    }
  });

  await t.test("B6 analytics RPC enforces tenant membership and date limits", {
    skip: process.env.M4_B6_ANALYTICS_ENABLED !== "true"
      ? "Enable only after the B6 migration is applied to the dedicated integration database"
      : false,
  }, async () => {
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Maputo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    const fromDate = new Date(`${today}T00:00:00.000Z`);
    fromDate.setUTCDate(fromDate.getUTCDate() - 6);
    const from = fromDate.toISOString().slice(0, 10);

    const ownAnalytics = await tenantA.rpc("get_tenant_analytics", {
      p_tenant_id: env.tenantAId,
      p_from: from,
      p_to: today,
    });
    assert.ifError(ownAnalytics.error);
    assert.ok(ownAnalytics.data?.summary, "Tenant A should receive its own analytics summary");
    assert.ok(Array.isArray(ownAnalytics.data?.daily), "Analytics should include the daily series");

    const foreignAnalytics = await tenantA.rpc("get_tenant_analytics", {
      p_tenant_id: env.tenantBId,
      p_from: from,
      p_to: today,
    });
    assert.ok(foreignAnalytics.error, "Tenant A must not query Tenant B analytics");
    assert.equal(foreignAnalytics.error.code, "42501");

    const oversizedWindow = await tenantA.rpc("get_tenant_analytics", {
      p_tenant_id: env.tenantAId,
      p_from: "2020-01-01",
      p_to: "2021-02-05",
    });
    assert.ok(oversizedWindow.error, "Analytics must reject a window longer than 366 days");
    assert.equal(oversizedWindow.error.code, "22023");
  });

  await t.test("tenant owners cannot invoke platform tenant provisioning", async () => {
    const { data: sessionData, error: sessionError } = await tenantA.auth.getSession();
    assert.ifError(sessionError);
    const authenticatedUserId = sessionData.session?.user?.id;
    assert.ok(authenticatedUserId, "Tenant A must retain the authenticated session established during sign-in");

    const adminCreate = await tenantA.rpc("admin_create_tenant", {
      tenant_name: "M4 Unauthorized Provisioning Attempt",
      tenant_slug: "m4-unauthorized-provisioning-attempt",
      owner_user_id: authenticatedUserId,
    });
    assert.ok(adminCreate.error, "Tenant owner must not create tenants through the platform-admin RPC");
    assert.equal(adminCreate.error.code, "42501");

    const selfCreate = await tenantA.rpc("create_tenant_for_current_user", {
      tenant_name: "M4 Unauthorized Self Provisioning",
      tenant_slug: "m4-unauthorized-self-provisioning",
    });
    assert.ok(selfCreate.error, "Tenant owner must not create a new tenant through the platform-only RPC");
    assert.equal(selfCreate.error.code, "42501");
  });

  await t.test("tenant A cannot mutate tenant B orders", async () => {
    const { data: before, error: beforeError } = await tenantB
      .from("orders")
      .select("id, status")
      .eq("tenant_id", env.tenantBId)
      .limit(1);
    assert.ifError(beforeError);
    assert.ok(before?.length, "Configure at least one dedicated order fixture for tenant B");

    const { data: changed, error: mutationError } = await tenantA
      .from("orders")
      .update({ status: "cancelled" })
      .eq("id", before[0].id)
      .eq("tenant_id", env.tenantBId)
      .select("id");
    if (mutationError) {
      assert.equal(
        mutationError.code,
        "42501",
        "Cross-tenant mutation may only fail because database privileges or RLS deny it",
      );
    } else {
      assert.equal(changed?.length ?? 0, 0, "Tenant A must not update tenant B orders");
    }

    const { data: after, error: afterError } = await tenantB
      .from("orders")
      .select("id, status")
      .eq("id", before[0].id)
      .eq("tenant_id", env.tenantBId)
      .single();
    assert.ifError(afterError);
    assert.equal(after.status, before[0].status, "Tenant B order must remain unchanged");
  });

  await t.test("tenant B cannot mutate tenant A orders", async () => {
    const { data: before, error: beforeError } = await tenantA
      .from("orders")
      .select("id, status")
      .eq("tenant_id", env.tenantAId)
      .limit(1);
    assert.ifError(beforeError);
    assert.ok(before?.length, "Configure at least one dedicated order fixture for tenant A");

    const { data: changed, error: mutationError } = await tenantB
      .from("orders")
      .update({ status: "cancelled" })
      .eq("id", before[0].id)
      .eq("tenant_id", env.tenantAId)
      .select("id");
    if (mutationError) {
      assert.equal(
        mutationError.code,
        "42501",
        "Cross-tenant mutation may only fail because database privileges or RLS deny it",
      );
    } else {
      assert.equal(changed?.length ?? 0, 0, "Tenant B must not update tenant A orders");
    }

    const { data: after, error: afterError } = await tenantA
      .from("orders")
      .select("id, status")
      .eq("id", before[0].id)
      .eq("tenant_id", env.tenantAId)
      .single();
    assert.ifError(afterError);
    assert.equal(after.status, before[0].status, "Tenant A order must remain unchanged");
  });

  await t.test("tenant A cannot transition tenant B order through the privileged RPC", async () => {
    const { data: orders, error: selectError } = await tenantB
      .from("orders")
      .select("id, status")
      .eq("tenant_id", env.tenantBId)
      .limit(1);
    assert.ifError(selectError);
    assert.ok(orders?.length, "Configure at least one dedicated order fixture for tenant B");

    const before = orders[0];
    const { data, error } = await tenantA.rpc("transition_order_status", {
      p_order_id: before.id,
      p_tenant_id: env.tenantBId,
      p_next_status: "cancelled",
    });

    assert.ifError(error);
    assert.equal(data, false, "Cross-tenant status transition must be rejected by the privileged RPC");

    const { data: after, error: afterError } = await tenantB
      .from("orders")
      .select("id, status")
      .eq("id", before.id)
      .eq("tenant_id", env.tenantBId)
      .single();
    assert.ifError(afterError);
    assert.equal(after.status, before.status, "Tenant B order status must remain unchanged");
  });

  await t.test("authenticated API users cannot update order status directly", async () => {
    const { data: orders, error: selectError } = await tenantA
      .from("orders")
      .select("id")
      .eq("tenant_id", env.tenantAId)
      .limit(1);
    assert.ifError(selectError);
    assert.ok(orders?.length, "Configure at least one dedicated order fixture for tenant A");

    const { error } = await tenantA
      .from("orders")
      .update({ status: "received" })
      .eq("id", orders[0].id)
      .eq("tenant_id", env.tenantAId);
    assert.ok(error, "Direct status UPDATE must be denied by database grants");
  });
});
