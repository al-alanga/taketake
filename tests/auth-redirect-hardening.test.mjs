import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("auth callback anchors redirects to the configured app origin", async () => {
  const source = await read("../src/app/auth/callback/route.ts");
  assert.match(source, /new URL\(process\.env\.NEXT_PUBLIC_APP_URL\)/);
  assert.match(source, /target\.origin !== appOrigin/);
  assert.match(source, /return `\$\{target\.pathname\}\$\{target\.search\}\$\{target\.hash\}`/);
});

test("auth callback rejects protocol-relative, backslash and encoded-backslash redirect tricks", async () => {
  const source = await read("../src/app/auth/callback/route.ts");
  for (const guard of [
    'value.startsWith("//")',
    'value.startsWith("/\\\\")',
    'value.startsWith("/%5c")',
    'value.startsWith("/%5C")',
  ]) assert.ok(source.includes(guard), `missing redirect guard: ${guard}`);
  assert.match(source, /target\.origin !== appOrigin/);
});

test("auth callback and tracking responses prevent referrer leakage and caching", async () => {
  const callback = await read("../src/app/auth/callback/route.ts");
  const tracking = await read("../src/app/api/orders/track/route.ts");
  assert.match(callback, /Referrer-Policy", "no-referrer"/);
  assert.match(callback, /Cache-Control", "no-store"/);
  assert.match(tracking, /Referrer-Policy": "no-referrer"/);
  assert.match(tracking, /Cache-Control": "no-store"/);
});
