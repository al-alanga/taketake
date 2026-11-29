import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("rate limiter allows exactly the configured count, including the first request", async () => {
  const migration = await read("../supabase/migrations/20261129200500_fix_rate_limit_first_request.sql");
  assert.match(migration, /on conflict \(key_hash\) do nothing[\s\S]*?returning true into v_inserted/i);
  assert.match(migration, /if coalesce\(v_inserted, false\) then\s+return true;/i);
  assert.match(migration, /if v_count >= p_limit then\s+return false;/i);
  assert.match(migration, /request_count = request_count \+ 1/i);
  assert.match(migration, /where updated_at < v_now - interval '24 hours'/i);
  assert.match(migration, /set search_path = ''/i);
  assert.match(migration, /grant execute on function public\.consume_public_rate_limit\(text, integer, integer\) to service_role/i);
});
