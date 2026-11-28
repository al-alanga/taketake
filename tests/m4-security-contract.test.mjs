import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("checkout applies server-side rate limiting before parsing request body", async () => {
  const source = await read("../src/app/api/orders/route.ts");
  const rateLimit = source.indexOf('rpc("consume_public_rate_limit"');
  const parseBody = source.indexOf("await request.json()");
  assert.notEqual(rateLimit, -1, "checkout must call the central rate limiter");
  assert.notEqual(parseBody, -1, "checkout must parse the body");
  assert.ok(rateLimit < parseBody, "rate limiting must happen before body parsing");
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
  assert.match(source, /revoke all on function[\\s\\S]*from public, anon, authenticated/i);
  assert.match(source, /grant execute on function[\\s\\S]*to service_role/i);
  assert.match(source, /length\\(key_hash\\) = 64/);
});

test("checkout source IP does not prefer the untrusted x-real-ip header", async () => {
  const source = await read("../src/app/api/orders/route.ts");
  assert.doesNotMatch(source, /headers\\.get\\("x-real-ip"\\)/);
});

test("tracking source IP does not prefer the untrusted x-real-ip header", async () => {
  const source = await read("../src/app/api/orders/track/route.ts");
  assert.doesNotMatch(source, /headers\\.get\\("x-real-ip"\\)/);
});
