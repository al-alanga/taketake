import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";

const env = process.env;
const config = {
  url: env.M4_TEST_SUPABASE_URL,
  anonKey: env.M4_TEST_SUPABASE_ANON_KEY,
  tenantA: {
    token: env.M4_TENANT_A_ACCESS_TOKEN,
    id: env.M4_TENANT_A_ID,
    orderId: env.M4_TENANT_A_ORDER_ID,
  },
  tenantB: {
    token: env.M4_TENANT_B_ACCESS_TOKEN,
    id: env.M4_TENANT_B_ID,
    orderId: env.M4_TENANT_B_ORDER_ID,
  },
};

const configured = Boolean(
  config.url &&
  config.anonKey &&
  config.tenantA.token &&
  config.tenantA.id &&
  config.tenantA.orderId &&
  config.tenantB.token &&
  config.tenantB.id &&
  config.tenantB.orderId
);

function authenticatedClient(accessToken) {
  return createClient(config.url, config.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
}

test(
  "M4 live integration: authenticated sessions cannot read or transition another tenant's orders",
  { skip: !configured && "Set M4_TEST_* environment variables to run live two-tenant checks." },
  async () => {
    assert.notEqual(config.tenantA.id, config.tenantB.id, "test tenants must be distinct");
    assert.notEqual(config.tenantA.orderId, config.tenantB.orderId, "test orders must be distinct");

    const [clientA, clientB] = [
      authenticatedClient(config.tenantA.token),
      authenticatedClient(config.tenantB.token),
    ];

    const [userA, userB] = await Promise.all([
      clientA.auth.getUser(),
      clientB.auth.getUser(),
    ]);
    assert.ifError(userA.error);
    assert.ifError(userB.error);
    assert.ok(userA.data.user, "tenant A token must resolve to a user");
    assert.ok(userB.data.user, "tenant B token must resolve to a user");
    assert.notEqual(userA.data.user.id, userB.data.user.id, "test users must be distinct");

    const [ordersA, ordersB] = await Promise.all([
      clientA.from("orders").select("id,tenant_id").eq("tenant_id", config.tenantA.id).limit(100),
      clientB.from("orders").select("id,tenant_id").eq("tenant_id", config.tenantB.id).limit(100),
    ]);
    assert.ifError(ordersA.error);
    assert.ifError(ordersB.error);
    assert.ok(ordersA.data.every((order) => order.tenant_id === config.tenantA.id));
    assert.ok(ordersB.data.every((order) => order.tenant_id === config.tenantB.id));

    const [crossReadA, crossReadB] = await Promise.all([
      clientA.from("orders").select("id,tenant_id").eq("id", config.tenantB.orderId),
      clientB.from("orders").select("id,tenant_id").eq("id", config.tenantA.orderId),
    ]);
    assert.ifError(crossReadA.error);
    assert.ifError(crossReadB.error);
    assert.deepEqual(crossReadA.data, [], "tenant A must not see tenant B's order");
    assert.deepEqual(crossReadB.data, [], "tenant B must not see tenant A's order");

    // A mismatched tenant/order pair must be rejected without changing either order.
    const [crossTransitionA, crossTransitionB] = await Promise.all([
      clientA.rpc("transition_order_status", {
        p_order_id: config.tenantB.orderId,
        p_tenant_id: config.tenantB.id,
        p_next_status: "accepted",
      }),
      clientB.rpc("transition_order_status", {
        p_order_id: config.tenantA.orderId,
        p_tenant_id: config.tenantA.id,
        p_next_status: "accepted",
      }),
    ]);
    assert.ifError(crossTransitionA.error);
    assert.ifError(crossTransitionB.error);
    assert.equal(crossTransitionA.data, false, "tenant A must not transition tenant B's order");
    assert.equal(crossTransitionB.data, false, "tenant B must not transition tenant A's order");
  }
);
