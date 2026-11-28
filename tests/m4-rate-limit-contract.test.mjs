import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const migration = read("../supabase/migrations/0011_public_tracking_rate_limit.sql");
const tracking = read("../src/app/api/orders/track/route.ts");
const checkout = read("../src/app/api/orders/route.ts");

test("database rate limiter is atomic, bounded and inaccessible to browser roles", () => {
  assert.match(migration, /key_hash text primary key check \(length\(key_hash\) = 64\)/i);
  assert.match(migration, /select window_started_at, request_count[\s\S]*?for update/i);
  assert.match(migration, /if v_count >= p_limit then\s+return false/i);
  assert.match(migration, /window_started_at = v_now, request_count = 1/i);
  assert.match(migration, /security definer[\s\S]*?set search_path = ''/i);
  assert.match(migration, /revoke all on function public\.consume_public_rate_limit\(text, integer, integer\) from public, anon, authenticated/i);
  assert.match(migration, /grant execute on function public\.consume_public_rate_limit\(text, integer, integer\) to service_role/i);
});

test("tracking endpoint enforces 30 requests per source per 60 seconds and returns HTTP 429", () => {
  assert.match(tracking, /p_limit:\s*30/);
  assert.match(tracking, /p_window_seconds:\s*60/);
  assert.match(tracking, /allowed !== true\).*?429/s);
  assert.match(tracking, /taketake-track-v1:/);
  assert.match(tracking, /Cache-Control": "no-store"/);
  assert.match(tracking, /rateError[\s\S]*?503/);
});

test("checkout endpoint enforces 20 attempts per source per 60 seconds and returns HTTP 429", () => {
  assert.match(checkout, /p_limit:\s*20/);
  assert.match(checkout, /p_window_seconds:\s*60/);
  assert.match(checkout, /allowed !== true\).*?429/s);
  assert.match(checkout, /taketake-checkout-v1:/);
  assert.match(checkout, /Cache-Control": "no-store"/);
  assert.match(checkout, /rateError[\s\S]*?503/);
});

test("tracking and checkout hash source identifiers before persistence", () => {
  assert.match(tracking, /createHash\("sha256"\)\.update\("taketake-track-v1:"\)\.update\(sourceIp\)\.digest\("hex"\)/);
  assert.match(checkout, /createHash\("sha256"\)\.update\("taketake-checkout-v1:"\)\.update\(sourceIp\)\.digest\("hex"\)/);
  assert.doesNotMatch(migration, /create table[^;]*ip_address/i);
});
