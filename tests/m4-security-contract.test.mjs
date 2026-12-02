import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("checkout applies server-side rate limiting before parsing request body", async () => {
  const source = await read("../src/app/api/orders/route.ts");
  const rateLimit = source.indexOf('rpc("consume_public_rate_limit"');
  const parseBody = source.indexOf("await request.text()");
  const decodeBody = source.indexOf("JSON.parse(rawBody)");
  assert.notEqual(rateLimit, -1, "checkout must call the central rate limiter");
  assert.notEqual(parseBody, -1, "checkout must read the bounded body");
  assert.ok(rateLimit < parseBody, "rate limiting must happen before body parsing");
  assert.ok(parseBody < decodeBody, "JSON parsing must follow bounded body reading");
  assert.match(source, /p_limit:\s*20/);
  assert.match(source, /p_window_seconds:\s*60/);
  assert.match(source, /allowed !== true[\s\S]*?429/);
});

test("checkout validates item quantity and delegates tenant/product/price checks to transactional RPC", async () => {
  const source = await read("../src/app/api/orders/route.ts");
  assert.match(source, /Number\.isInteger\(quantity\)/);
  assert.match(source, /Number\(quantity\) < 1/);
  assert.match(source, /Number\(quantity\) > 99/);
  assert.match(source, /rpc\("create_public_order"/);
  assert.match(source, /p_items:\s*items/);
  assert.match(source, /p_tracking_token_hash:\s*trackingHash/);
  assert.doesNotMatch(source, /input\.price|row\.price|input\.total/i);
});

test("tracking validates token shape, hashes it, and applies a separate rate limit", async () => {
  const source = await read("../src/app/api/orders/track/route.ts");
  assert.match(source, /\[A-Za-z0-9_-\]\{40,60\}/);
  assert.match(source, /createHash\("sha256"\)\.update\(token\)/);
  assert.match(source, /rpc\("consume_public_rate_limit"/);
  assert.match(source, /p_limit:\s*30/);
  assert.match(source, /p_window_seconds:\s*60/);
  assert.match(source, /allowed !== true[\s\S]*?429/);
  assert.match(source, /rpc\("get_public_order_status"/);
});

test("rate-limit database function is restricted to service_role and uses row locking", async () => {
  const source = await read("../supabase/migrations/0011_public_tracking_rate_limit.sql");
  assert.match(source, /security definer/i);
  assert.match(source, /set search_path = ''/i);
  assert.match(source, /for update/i);
  assert.match(source, /revoke all on function[\s\S]*from public, anon, authenticated/i);
  assert.match(source, /grant execute on function[\s\S]*to service_role/i);
  assert.match(source, /length\(key_hash\) = 64/);
});

test("checkout source IP does not prefer the untrusted x-real-ip header", async () => {
  const source = await read("../src/app/api/orders/route.ts");
  assert.doesNotMatch(source, /headers\.get\("x-real-ip"\)/);
});

test("tracking source IP does not prefer the untrusted x-real-ip header", async () => {
  const source = await read("../src/app/api/orders/track/route.ts");
  assert.doesNotMatch(source, /headers\.get\("x-real-ip"\)/);
});

test("transactional checkout SQL scopes tenant, requires published products, and calculates prices server-side", async () => {
  const source = await read("../supabase/migrations/0008_public_checkout.sql");
  assert.match(source, /where t\.slug = p_slug and t\.status in \('trial', 'active'\)/);
  assert.match(source, /p\.tenant_id = v_tenant\.id and p\.status = 'published'/);
  assert.match(source, /v_subtotal := v_subtotal \+ \(v_product\.price_minor \* v_qty\)/);
  assert.match(source, /insert into public\.order_items/);
  assert.match(source, /security definer/i);
  assert.match(source, /set search_path = ''/i);
  assert.match(source, /grant execute on function[\s\S]*to service_role/i);
});

test("public tracking SQL looks up orders only by the stored token hash", async () => {
  const source = await read("../supabase/migrations/0009_public_order_tracking.sql");
  assert.match(source, /p_tracking_token_hash/);
  assert.match(source, /tracking_token_hash = p_tracking_token_hash/);
  assert.match(source, /revoke all on function[\s\S]*from public, anon, authenticated/i);
  assert.match(source, /grant execute on function[\s\S]*to service_role/i);
});

test("checkout and tracking fail closed when the rate-limit RPC returns an error", async () => {
  const checkout = await read("../src/app/api/orders/route.ts");
  const tracking = await read("../src/app/api/orders/track/route.ts");
  for (const source of [checkout, tracking]) {
    const rateError = source.indexOf("if (rateError)");
    const following = source.slice(rateError, rateError + 250);
    assert.notEqual(rateError, -1, "route must handle rate-limit RPC errors");
    assert.match(following, /503/, "rate-limit RPC failure must return HTTP 503");
  }
});

test("checkout SQL rejects untrusted callers and limits order input size", async () => {
  const source = await read("../supabase/migrations/0008_public_checkout.sql");
  assert.match(source, /jsonb_array_length\(p_items\) > 50/);
  assert.match(source, /length\(trim\(coalesce\(p_customer_name, ''\)\)\) not between 2 and 120/);
  assert.match(source, /length\(trim\(coalesce\(p_customer_phone, ''\)\)\) not between 7 and 40/);
  assert.match(source, /revoke all on function public\.create_public_order[\s\S]*from public, anon, authenticated/i);
  assert.match(source, /grant execute on function public\.create_public_order[\s\S]*to service_role/i);
});

test("audit trigger function cannot be called directly by API roles", async () => {
  const source = await read("../supabase/migrations/0012_restrict_audit_trigger_exec.sql");
  assert.match(source, /revoke all on function public\.audit_order_status_change\(\) from public, anon, authenticated/i);
});

test("tenant provisioning RPCs require an authenticated platform administrator", async () => {
  const onboarding = await read("../supabase/migrations/0004_platform_admins_and_provisioning_guard.sql");
  const provisioning = await read("../supabase/migrations/0005_admin_tenant_provisioning.sql");
  assert.match(onboarding, /current_user_id is null or not public\.is_platform_admin\(\)/i);
  assert.match(provisioning, /auth\.uid\(\) is null or not public\.is_platform_admin\(\)/i);
  assert.match(provisioning, /owner_user_id is null or not exists/i);
  assert.match(provisioning, /revoke all on function public\.admin_create_tenant\(text, text, uuid\) from public/i);
  assert.match(provisioning, /grant execute on function public\.admin_create_tenant\(text, text, uuid\) to authenticated/i);
});

test("tenant isolation policies derive access from the authenticated user's membership", async () => {
  const schema = await read("../supabase/migrations/0001_core_multitenant.sql");
  assert.match(schema, /create policy orders_select_member[\s\S]*?public\.is_tenant_member\(tenant_id\)/i);
  assert.match(schema, /create policy products_select_member[\s\S]*?public\.is_tenant_member\(tenant_id\)/i);
  assert.match(schema, /create policy order_items_select_member[\s\S]*?public\.is_tenant_member\(tenant_id\)/i);
  assert.match(schema, /create policy orders_update_operations[\s\S]*?public\.has_tenant_role\(tenant_id/i);
});


test("merchant order transitions are enforced by the guarded database function", async () => {
  const action = await read("../src/app/painel/encomendas/actions.ts");
  const migration = await read("../supabase/migrations/0014_guard_order_status_transition.sql");
  assert.match(action, /rpc\("transition_order_status"/);
  assert.match(action, /p_tenant_id: membership\.tenant_id/);
  assert.match(migration, /v_current_status = 'received'[\s\S]*?v_next_status in \('accepted'[\s\S]*?'cancelled'/i);
  assert.match(migration, /v_current_status = 'accepted'[\s\S]*?v_next_status in \('preparing'[\s\S]*?'cancelled'/i);
  assert.match(migration, /v_current_status = 'preparing'[\s\S]*?v_next_status in \('ready'[\s\S]*?'cancelled'/i);
  assert.match(migration, /v_current_status = 'ready'[\s\S]*?v_next_status in \('completed'[\s\S]*?'cancelled'/i);
  assert.doesNotMatch(action, /from\("orders"\)\.update\(/);
});

test("kitchen role can only move an order into preparing or ready", async () => {
  const source = await read("../src/app/painel/encomendas/actions.ts");
  const migration = await read("../supabase/migrations/0014_guard_order_status_transition.sql");
  assert.match(source, /membership\.role === "kitchen" && !canKitchenTransition\(nextStatus\)/);
  const workflow = await read("../src/lib/order-workflow.ts");
  assert.match(workflow, /KITCHEN_TARGET_STATUSES = \["preparing", "ready"\]/);
  assert.match(migration, /v_role = 'kitchen'[\s\S]*?v_next_status not in \('preparing'[\s\S]*?'ready'/i);
  assert.match(source, /if \(transitionError\)/);
  assert.match(source, /if \(changed !== true\)/);
});

test("rate-limit storage is inaccessible to public API roles and RPC is service-role only", async () => {
  const source = await read("../supabase/migrations/0011_public_tracking_rate_limit.sql");
  assert.match(source, /alter table public\.public_endpoint_rate_limits enable row level security/i);
  assert.match(source, /revoke all on public\.public_endpoint_rate_limits from public, anon, authenticated/i);
  assert.match(source, /security definer[\s\S]*?set search_path = ''/i);
  assert.match(source, /revoke all on function public\.consume_public_rate_limit\(text, integer, integer\) from public, anon, authenticated/i);
  assert.match(source, /grant execute on function public\.consume_public_rate_limit\(text, integer, integer\) to service_role/i);
});

test("administrative SECURITY DEFINER provisioning functions pin search_path and check platform admin", async () => {
  const files = [
    "../supabase/migrations/0004_platform_admins_and_provisioning_guard.sql",
    "../supabase/migrations/0005_admin_tenant_provisioning.sql",
  ];
  const [onboarding, provisioning] = await Promise.all(files.map(read));
  assert.match(onboarding, /create or replace function public\.create_tenant_for_current_user[\s\S]*?security definer[\s\S]*?set search_path = ''[\s\S]*?not public\.is_platform_admin\(\)/i);
  assert.match(provisioning, /create or replace function public\.admin_create_tenant[\s\S]*?security definer[\s\S]*?set search_path = ''[\s\S]*?not public\.is_platform_admin\(\)/i);
});


test("order status updates are scoped by the guarded RPC to the authenticated user's tenant", async () => {
  const action = await read("../src/app/painel/encomendas/actions.ts");
  const migration = await read("../supabase/migrations/0014_guard_order_status_transition.sql");
  assert.match(action, /rpc\("transition_order_status"/);
  assert.match(action, /p_tenant_id: membership\.tenant_id/);
  assert.match(migration, /m\.tenant_id = p_tenant_id[\s\S]*?m\.user_id = auth\.uid\(\)/);
  assert.match(migration, /o\.id = p_order_id and o\.tenant_id = p_tenant_id/i);
  assert.match(migration, /for update/i);
  assert.match(migration, /status = v_current_status/i);
});

test("tenant provisioning rejects non-platform administrators and validates the target owner", async () => {
  const source = await read("../supabase/migrations/0005_admin_tenant_provisioning.sql");
  assert.match(source, /if auth\.uid\(\) is null or not public\.is_platform_admin\(\) then/i);
  assert.match(source, /not exists \(select 1 from auth\.users u where u\.id = owner_user_id\)/i);
  assert.match(source, /insert into public\.audit_logs[\s\S]*?tenant\.created/i);
});

test("lead form reset uses a payment preference accepted by the API", async () => {
  const page = await read("../src/app/page.tsx");
  const api = await read("../src/app/api/leads/route.ts");
  const resetStart = page.indexOf("setLeadForm({ name:");
  assert.notEqual(resetStart, -1, "successful submission must reset the form");
  const reset = page.slice(resetStart, page.indexOf("});", resetStart) + 3);
  const match = reset.match(/paymentPreference:\s*"([^"]+)"/);
  assert.ok(match, "reset must restore a payment preference");
  const allowed = [...api.matchAll(/"((?:M-Pesa|e-Mola|Transferência)[^"]*)"/g)].map((item) => item[1]);
  assert.ok(allowed.includes(match[1]), "reset preference must be accepted by the lead API");
});

test("checkout maps expected SQL validation errors separately from unexpected service failures", async () => {
  const source = await read("../src/app/api/orders/route.ts");
  assert.match(source, /\["22023", "22003"\]\.includes\(error\.code\)/);
  assert.match(source, /error\.code === "P0002"[\s\S]*?404/);
  assert.match(source, /temporariamente indisponível[\s\S]*?503/);
  assert.doesNotMatch(source, /if \(error \|\| !Array\.isArray\(data\)[\s\S]{0,250}return json\(\{ error: "Não foi possível registar a encomenda[\s\S]*?400/);
});

test("tracking reports backend RPC errors as service unavailable, not a server exception", async () => {
  const source = await read("../src/app/api/orders/track/route.ts");
  assert.match(source, /if \(error\)[\s\S]*?temporariamente indisponível[\s\S]*?503/);
  assert.doesNotMatch(source, /Não foi possível consultar a encomenda\."\s*\},\s*500/);
});


test("public checkout derives its rate-limit key from a validated forwarded IP, not x-real-ip", async () => {
  const source = await read("../src/app/api/orders/route.ts");
  assert.match(source, /import \{ isIP \} from "node:net"/);
  assert.match(source, /headers\.get\("x-forwarded-for"\)/);
  assert.match(source, /\.reverse\(\)\.find\(\(candidate\) => isIP\(candidate\) !== 0\)/);
  assert.match(source, /if \(!sourceIp\) return json\([\s\S]*?503\);/);
  assert.match(source, /Never trust x-real-ip/i);
  assert.doesNotMatch(source, /headers\.get\("x-real-ip"\)/);
});


test("public tracking uses the same validated forwarded-IP contract for rate limiting", async () => {
  const source = await read("../src/app/api/orders/track/route.ts");
  assert.match(source, /import \{ isIP \} from "node:net"/);
  assert.match(source, /headers\.get\("x-forwarded-for"\)/);
  assert.match(source, /\.reverse\(\)\.find\(\(candidate\) => isIP\(candidate\) !== 0\)/);
  assert.match(source, /if \(!sourceIp\) return response\([\s\S]*?503\);/);
  assert.doesNotMatch(source, /headers\.get\("x-real-ip"\)/);
});

test("tenant API grants are least-privilege and permit only operational order status updates", async () => {
  const migration = await read("../supabase/migrations/0013_api_table_grants.sql");
  assert.match(migration, /revoke all privileges on table[\s\S]*?from public, anon, authenticated/i);
  assert.match(migration, /revoke truncate, references, trigger on table[\s\S]*?from public, anon, authenticated, service_role/i);
  assert.match(migration, /grant select on table public\.tenants, public\.products, public\.categories to anon/i);
  assert.match(migration, /grant select on table[\s\S]*?public\.orders, public\.order_items, public\.audit_logs[\s\S]*?to authenticated/i);
  assert.match(migration, /grant insert, delete on table public\.memberships to authenticated/i);
  assert.match(migration, /grant update \(role\) on public\.memberships to authenticated/i);
  assert.match(migration, /grant insert, delete on table public\.locations, public\.categories, public\.products to authenticated/i);
  assert.match(migration, /grant update \(status, updated_at\) on public\.orders to authenticated/i);
  assert.doesNotMatch(migration, /grant update on table public\.orders to authenticated/i);
  assert.doesNotMatch(migration, /grant\s+all\s+privileges/i);
});

test("order status changes go through the database transition guard", async () => {
  const action = await read("../src/app/painel/encomendas/actions.ts");
  const migration = await read("../supabase/migrations/0014_guard_order_status_transition.sql");
  const lifecycleMigration = await read("../supabase/migrations/20261130165000_enforce_tenant_lifecycle_on_order_transition.sql");
  assert.match(action, /rpc\("transition_order_status"/);
  assert.doesNotMatch(action, /from\("orders"\)\.update\(/);
  assert.match(lifecycleMigration, /revoke update on table public\.orders from public, anon, authenticated/i);
  assert.match(migration, /security definer/i);
  assert.match(migration, /set search_path = ''/i);
  assert.match(migration, /auth\.uid\(\)/);
  assert.match(migration, /m\.tenant_id = p_tenant_id[\s\S]*?m\.user_id = auth\.uid\(\)/);
  assert.match(migration, /v_role = 'kitchen'[\s\S]*?preparing[\s\S]*?ready/);
  assert.match(migration, /v_current_status = 'received'[\s\S]*?v_current_status = 'ready'/);
  assert.match(migration, /revoke all on function public\.transition_order_status\(uuid, uuid, text\) from public, anon/i);
  assert.match(migration, /grant execute on function public\.transition_order_status\(uuid, uuid, text\) to authenticated/i);
});

test("API grants remain least-privilege after migrations 0013–0015", async () => {
  const grants = await read("../supabase/migrations/0013_api_table_grants.sql");
  const transition = await read("../supabase/migrations/0014_guard_order_status_transition.sql");
  const lifecycle = await read("../supabase/migrations/20261130165000_enforce_tenant_lifecycle_on_order_transition.sql");
  const backend = await read("../supabase/migrations/0015_service_role_backend_grants.sql");

  assert.match(grants, /grant select on table public\.tenants, public\.products, public\.categories to anon/i);
  assert.match(grants, /revoke all privileges on table[\s\S]*?from public, anon, authenticated/i);
  assert.match(lifecycle, /revoke update on table public\.orders from public, anon, authenticated/i);
  assert.match(lifecycle, /grant execute on function public\.transition_order_status\(uuid, uuid, text\) to authenticated/i);
  assert.match(backend, /grant select, insert, update, delete on table[\s\S]*?to service_role/i);
  assert.match(backend, /revoke truncate, references, trigger[\s\S]*?from service_role/i);
});

test("tenant row-level policies enforce membership and public storefront publication rules", async () => {
  const migration = await read("../supabase/migrations/0001_core_multitenant.sql");
  const storefront = await read("../supabase/migrations/0005_public_storefront_read.sql");
  assert.match(migration, /create policy tenants_select_member[\s\S]*?is_tenant_member\(id\)/i);
  assert.match(migration, /create policy memberships_select_same_tenant[\s\S]*?is_tenant_member\(tenant_id\)/i);
  assert.match(migration, /create policy orders_select_member[\s\S]*?is_tenant_member\(tenant_id\)/i);
  assert.match(migration, /create policy products_select_member[\s\S]*?is_tenant_member\(tenant_id\)/i);
  assert.match(storefront, /create policy products_public_storefront_select[\s\S]*?status = 'published'[\s\S]*?t\.status in \('trial', 'active'\)/i);
  assert.match(storefront, /create policy categories_public_storefront_select[\s\S]*?is_active[\s\S]*?t\.status in \('trial', 'active'\)/i);
});