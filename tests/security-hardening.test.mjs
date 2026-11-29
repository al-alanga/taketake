import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("auth callback rejects protocol-relative and backslash-based redirect targets", async () => {
  const source = await read("../src/app/auth/callback/route.ts");
  assert.match(source, /value\.startsWith\("\/\/"\)/);
  assert.ok(source.includes('value.startsWith("/\\\\")'));
  assert.match(source, /target\.origin !== appOrigin/);
  assert.match(source, /new URL\(next, appOrigin\)/);
});

test("baseline security headers are configured for every application route", async () => {
  const source = await read("../next.config.ts");
  for (const header of [
    "X-Content-Type-Options",
    "X-Frame-Options",
    "Referrer-Policy",
    "Permissions-Policy",
    "Content-Security-Policy",
    "Strict-Transport-Security",
    "frame-ancestors 'none'",
  ]) assert.ok(source.includes(header), `missing security header or directive: ${header}`);
});

test("public lead intake has a bounded server-side rate limit and fails closed", async () => {
  const source = await read("../src/app/api/leads/route.ts");
  assert.match(source, /rpc\("consume_public_rate_limit"/);
  assert.match(source, /p_limit:\s*5/);
  assert.match(source, /p_window_seconds:\s*60/);
  assert.match(source, /allowed !== true[\s\S]*?429/);
  assert.match(source, /if \(rateError\)[\s\S]*?503/);
});

test("tracking responses prohibit referrer transmission", async () => {
  const source = await read("../src/app/api/orders/track/route.ts");
  assert.match(source, /Referrer-Policy": "no-referrer"/);
});

test("auth callback never trusts the incoming Host header as redirect origin", async () => {
  const source = await read("../src/app/auth/callback/route.ts");
  assert.match(source, /Do not derive redirect origin from the incoming Host header/);
  assert.match(source, /: "https:\/\/tekateka-bubble-shop\.vercel\.app"/);
  assert.doesNotMatch(source, /:\s*request\.nextUrl\.origin/);
});
